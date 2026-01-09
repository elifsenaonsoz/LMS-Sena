#!/usr/bin/env python3
"""
OMR Worker v4 - Template/ROI aware multi-column bubble detection

Inputs:
  worker.py <image_path> <config_json> [output_dir]

Config (JSON):
  - numQuestions (int)
  - numOptions (int)
  - options (["A","B","C","D","E"]) optional
  - questionRange ([start,end]) optional (1-based, inclusive)
  - answers_main ({x,y,w,h}) optional (normalized ROI on warped sheet)

Outputs:
  - Prints a single JSON object to stdout (last line).
  - If output_dir provided, writes:
      - result.json
      - warped.png
      - answers_roi.png
      - roi_boxes.png
"""

import cv2
import numpy as np
import sys
import json
import base64
import os

DEBUG = os.environ.get('OMR_DEBUG', '0') == '1'

def debug_log(msg):
    if DEBUG:
        print(f"[DEBUG] {msg}", file=sys.stderr)

def detect_bubble_circles(gray_image, min_radius=6, max_radius=18):
    """
    Detect bubble circles via HoughCircles.
    Returns list of (cx, cy, r) tuples (float).
    """
    img = cv2.medianBlur(gray_image, 5)

    # Try multiple param2 (accumulator threshold) values to handle different scans.
    candidates = []
    for param2 in [32, 30, 28, 26, 24, 22, 20]:
        circles = cv2.HoughCircles(
            img,
            cv2.HOUGH_GRADIENT,
            dp=1.2,
            minDist=max(10, int(min_radius * 1.7)),
            param1=120,
            param2=param2,
            minRadius=min_radius,
            maxRadius=max_radius,
        )
        if circles is None:
            continue
        c = circles[0]
        candidates.append((param2, c))

    if not candidates:
        return []

    # Prefer the result with the highest count (but avoid obvious noise explosions).
    candidates.sort(key=lambda x: len(x[1]), reverse=True)
    best_param2, best = candidates[0]

    circles = [(float(x), float(y), float(r)) for (x, y, r) in best]
    if not circles:
        return []

    median_r = _median_radius(circles)
    min_r = max(3.0, median_r * 0.75)
    max_r = median_r * 1.25
    circles = [c for c in circles if min_r <= c[2] <= max_r]

    # Simple de-dup (keep first; remove near-identical centers)
    circles.sort(key=lambda c: c[2], reverse=True)
    kept = []
    min_dist = median_r * 0.6
    for c in circles:
        cx, cy, r = c
        ok = True
        for (kx, ky, kr) in kept:
            if ((cx - kx) ** 2 + (cy - ky) ** 2) ** 0.5 < min_dist:
                ok = False
                break
        if ok:
            kept.append(c)

    debug_log(f"Hough circles: raw={len(best)}, filtered={len(kept)} (param2={best_param2}, r~{median_r:.1f})")
    return kept

def kmeans_1d(values, k, iters=12):
    if k <= 0:
        return []
    if not values:
        return [0.0] * k

    xs = sorted(float(v) for v in values)
    if len(xs) < k:
        return [xs[min(i, len(xs) - 1)] for i in range(k)]

    centers = []
    for i in range(k):
        q = (i + 0.5) / k
        idx = int(q * (len(xs) - 1))
        centers.append(xs[idx])

    for _ in range(iters):
        clusters = [[] for _ in range(k)]
        for x in xs:
            best_i = 0
            best_d = abs(x - centers[0])
            for i in range(1, k):
                d = abs(x - centers[i])
                if d < best_d:
                    best_d = d
                    best_i = i
            clusters[best_i].append(x)

        new_centers = []
        for i in range(k):
            if clusters[i]:
                new_centers.append(float(np.mean(clusters[i])))
            else:
                new_centers.append(centers[i])

        shift = sum(abs(new_centers[i] - centers[i]) for i in range(k))
        centers = new_centers
        if shift < 1e-3:
            break

    return centers

def cluster_rows_from_circles(circles):
    if not circles:
        return []
    circles_sorted = sorted(circles, key=lambda c: c[1])
    ys = [c[1] for c in circles_sorted]
    y_diffs = np.diff(ys) if len(ys) > 1 else []
    med_dy = float(np.median(y_diffs)) if len(y_diffs) > 0 else 18.0
    tol_y = max(6.0, med_dy * 0.55)

    rows = []
    current = [circles_sorted[0]]
    current_y = circles_sorted[0][1]
    for c in circles_sorted[1:]:
        if abs(c[1] - current_y) <= tol_y:
            current.append(c)
        else:
            rows.append(current)
            current = [c]
            current_y = c[1]
    if current:
        rows.append(current)

    debug_log(f"Row clusters (circles): {len(rows)} (tol_y={tol_y:.1f}, med_dy={med_dy:.1f})")
    return rows

def build_rows_from_circles(circles, num_options):
    """
    Builds ordered rows of length num_options, each entry a circle tuple or None.
    Uses k-means over X to estimate option columns.
    """
    if not circles:
        return [], []

    option_centers = sorted(kmeans_1d([c[0] for c in circles], num_options))
    rows = cluster_rows_from_circles(circles)

    built = []
    for row in rows:
        picked = [None] * num_options
        for (cx, cy, r) in row:
            best_i = 0
            best_d = abs(cx - option_centers[0])
            for i in range(1, num_options):
                d = abs(cx - option_centers[i])
                if d < best_d:
                    best_d = d
                    best_i = i

            prev = picked[best_i]
            if prev is None:
                picked[best_i] = (cx, cy, r)
            else:
                if abs(cx - option_centers[best_i]) < abs(prev[0] - option_centers[best_i]):
                    picked[best_i] = (cx, cy, r)

        present = sum(1 for p in picked if p is not None)
        if present >= max(3, int(num_options * 0.6)):
            built.append(picked)

    debug_log(f"Built rows: {len(built)} (options={num_options})")
    return built, option_centers

def order_points(pts):
    """Order points: top-left, top-right, bottom-right, bottom-left"""
    rect = np.zeros((4, 2), dtype="float32")
    s = pts.sum(axis=1)
    rect[0] = pts[np.argmin(s)]
    rect[2] = pts[np.argmax(s)]
    diff = np.diff(pts, axis=1)
    rect[1] = pts[np.argmin(diff)]
    rect[3] = pts[np.argmax(diff)]
    return rect

def four_point_transform(image, pts):
    """Apply perspective transform"""
    rect = order_points(pts)
    (tl, tr, br, bl) = rect
    
    widthA = np.sqrt(((br[0] - bl[0]) ** 2) + ((br[1] - bl[1]) ** 2))
    widthB = np.sqrt(((tr[0] - tl[0]) ** 2) + ((tr[1] - tl[1]) ** 2))
    maxWidth = max(int(widthA), int(widthB))
    
    heightA = np.sqrt(((tr[0] - br[0]) ** 2) + ((tr[1] - br[1]) ** 2))
    heightB = np.sqrt(((tl[0] - bl[0]) ** 2) + ((tl[1] - bl[1]) ** 2))
    maxHeight = max(int(heightA), int(heightB))
    
    dst = np.array([
        [0, 0],
        [maxWidth - 1, 0],
        [maxWidth - 1, maxHeight - 1],
        [0, maxHeight - 1]], dtype="float32")
    
    M = cv2.getPerspectiveTransform(rect, dst)
    warped = cv2.warpPerspective(image, M, (maxWidth, maxHeight))
    return warped

def find_document_contour(edged):
    """Find the largest 4-sided contour"""
    cnts = cv2.findContours(edged.copy(), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    cnts = cnts[0] if len(cnts) == 2 else cnts[1]
    cnts = sorted(cnts, key=cv2.contourArea, reverse=True)
    
    for c in cnts:
        peri = cv2.arcLength(c, True)
        approx = cv2.approxPolyDP(c, 0.02 * peri, True)
        if len(approx) == 4:
            return approx
    return None

def find_all_bubbles(gray_image, min_size=10, max_size=60):
    """
    Find all circular bubble contours in the image.
    Returns list of (cx, cy, w, h, contour, area) tuples.
    """
    # Multiple threshold methods for robustness
    thresh1 = cv2.threshold(gray_image, 0, 255, cv2.THRESH_BINARY_INV | cv2.THRESH_OTSU)[1]
    
    thresh2 = cv2.adaptiveThreshold(
        gray_image, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY_INV, 11, 2
    )
    
    # Use both
    combined = cv2.bitwise_or(thresh1, thresh2)
    
    # Morphological operations to clean up
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    combined = cv2.morphologyEx(combined, cv2.MORPH_CLOSE, kernel)
    
    # Find contours
    cnts = cv2.findContours(combined.copy(), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    cnts = cnts[0] if len(cnts) == 2 else cnts[1]
    
    bubbles = []
    
    for c in cnts:
        (x, y, w, h) = cv2.boundingRect(c)
        cx, cy = x + w//2, y + h//2
        ar = w / float(h) if h > 0 else 0
        
        # Bubble heuristics
        if 0.5 <= ar <= 2.0 and min_size <= w <= max_size and min_size <= h <= max_size:
            area = cv2.contourArea(c)
            perimeter = cv2.arcLength(c, True)
            if perimeter > 0:
                circularity = 4 * np.pi * area / (perimeter * perimeter)
                if circularity > 0.2:  # Allow some flexibility
                    bubbles.append((cx, cy, w, h, c, area))
    
    debug_log(f"Found {len(bubbles)} potential bubbles")
    return bubbles, combined  # Return threshold image too

def cluster_by_y(bubbles, tolerance=15):
    """Cluster bubbles into rows based on Y position."""
    if not bubbles:
        return []
    
    sorted_by_y = sorted(bubbles, key=lambda b: b[1])
    
    rows = []
    current_row = [sorted_by_y[0]]
    current_y = sorted_by_y[0][1]
    
    for bubble in sorted_by_y[1:]:
        if abs(bubble[1] - current_y) <= tolerance:
            current_row.append(bubble)
        else:
            rows.append(current_row)
            current_row = [bubble]
            current_y = bubble[1]
    
    if current_row:
        rows.append(current_row)
    
    return rows

def _median_size(bubbles):
    if not bubbles:
        return 20, 20
    ws = [b[2] for b in bubbles]
    hs = [b[3] for b in bubbles]
    return int(np.median(ws)), int(np.median(hs))

def _median_radius(circles):
    if not circles:
        return 10.0
    rs = [c[2] for c in circles]
    return float(np.median(rs))

def _group_row_into_blocks(row_bubbles_sorted, gap_threshold):
    blocks = []
    current = []
    prev_x = None
    for bubble in row_bubbles_sorted:
        cx = bubble[0]
        if prev_x is None or (cx - prev_x) <= gap_threshold:
            current.append(bubble)
        else:
            blocks.append(current)
            current = [bubble]
        prev_x = cx
    if current:
        blocks.append(current)
    return blocks

def _select_block_bubbles(block, num_options, median_w, median_h):
    block_sorted = sorted(block, key=lambda b: b[0])
    if len(block_sorted) <= num_options:
        return block_sorted

    scored = []
    for b in block_sorted:
        (_, _, w, h, _, _) = b
        scored.append((abs(w - median_w) + abs(h - median_h), b))
    scored.sort(key=lambda x: x[0])
    chosen = [b for (_, b) in scored[:num_options]]
    return sorted(chosen, key=lambda b: b[0])

def build_question_blocks_from_circles(circles, num_options):
    """
    Build per-question blocks from detected circles.
    Each block is a list of tuples shaped like the contour bubbles: (cx, cy, w, h, contour, area)
    contour/area are None/0 placeholders (we sample by circle geometry).
    """
    if not circles:
        return []

    median_r = _median_radius(circles)
    tol_y = max(8, int(median_r * 1.4))

    circles_sorted = sorted(circles, key=lambda c: c[1])
    rows = []
    current = [circles_sorted[0]]
    current_y = circles_sorted[0][1]
    for c in circles_sorted[1:]:
        if abs(c[1] - current_y) <= tol_y:
            current.append(c)
        else:
            rows.append(current)
            current = [c]
            current_y = c[1]
    if current:
        rows.append(current)

    debug_log(f"Circle rows: {len(rows)} (tol_y={tol_y})")

    blocks = []
    for row in rows:
        if len(row) < max(2, num_options):
            continue

        row_sorted = sorted(row, key=lambda c: c[0])
        xs = [c[0] for c in row_sorted]
        x_diffs = np.diff(xs) if len(xs) > 1 else []
        med_dx = float(np.median(x_diffs)) if len(x_diffs) > 0 else float(median_r * 2.4)
        gap_threshold = max(float(median_r) * 6.0, med_dx * 3.2)

        # Split into blocks by large gaps in X
        current_block = [row_sorted[0]]
        prev_x = row_sorted[0][0]
        for c in row_sorted[1:]:
            if (c[0] - prev_x) > gap_threshold:
                blocks.append(current_block)
                current_block = [c]
            else:
                current_block.append(c)
            prev_x = c[0]
        if current_block:
            blocks.append(current_block)

    # Normalize blocks to "bubble tuples" and select exactly num_options per question.
    normalized = []
    for blk in blocks:
        if len(blk) < num_options:
            continue
        blk_sorted = sorted(blk, key=lambda c: c[0])

        # Choose the best num_options circles by radius consistency.
        rs = [c[2] for c in blk_sorted]
        median_blk_r = float(np.median(rs)) if rs else median_r
        scored = []
        for (cx, cy, r) in blk_sorted:
            scored.append((abs(r - median_blk_r), (cx, cy, int(r * 2), int(r * 2), None, 0)))
        scored.sort(key=lambda x: x[0])
        chosen = [b for (_, b) in scored[:num_options]]
        chosen_sorted = sorted(chosen, key=lambda b: b[0])
        normalized.append(chosen_sorted)

    debug_log(f"Circle blocks: {len(normalized)}")
    return normalized

def build_question_blocks(bubbles, num_options):
    if not bubbles:
        return []

    median_w, median_h = _median_size(bubbles)
    tol_y = max(8, int(median_h * 0.65))

    rows = cluster_by_y(bubbles, tolerance=tol_y)
    debug_log(f"Row clusters: {len(rows)} (tol_y={tol_y})")

    blocks = []
    for row in rows:
        if len(row) < max(2, num_options - 2):
            continue

        row_sorted = sorted(row, key=lambda b: b[0])
        xs = [b[0] for b in row_sorted]
        x_diffs = np.diff(xs) if len(xs) > 1 else []
        med_dx = float(np.median(x_diffs)) if len(x_diffs) > 0 else float(median_w * 1.5)
        gap_threshold = max(30.0, float(median_w) * 2.6, med_dx * 3.0)

        row_blocks = _group_row_into_blocks(row_sorted, gap_threshold)
        for blk in row_blocks:
            if len(blk) < max(2, num_options - 2):
                continue
            chosen = _select_block_bubbles(blk, num_options, median_w, median_h)
            blocks.append(chosen)

    debug_log(f"Question blocks: {len(blocks)}")
    return blocks

def order_blocks_by_columns(blocks):
    if not blocks:
        return []

    block_meta = []
    for blk in blocks:
        cxs = [b[0] for b in blk]
        cys = [b[1] for b in blk]
        cx = float(np.mean(cxs))
        cy = float(np.mean(cys))
        block_meta.append((cx, cy, blk))

    block_meta.sort(key=lambda x: x[0])
    xs = [b[0] for b in block_meta]
    x_diffs = np.diff(xs) if len(xs) > 1 else []
    med_dx = float(np.median(x_diffs)) if len(x_diffs) > 0 else 100.0
    col_threshold = max(60.0, med_dx * 4.0)

    cols = []
    current = []
    current_x = None
    for cx, cy, blk in block_meta:
        if current_x is None:
            current_x = cx
            current = [(cx, cy, blk)]
        elif abs(cx - current_x) <= col_threshold:
            current.append((cx, cy, blk))
            current_x = (current_x * 0.8) + (cx * 0.2)
        else:
            cols.append(current)
            current_x = cx
            current = [(cx, cy, blk)]
    if current:
        cols.append(current)

    cols.sort(key=lambda c: float(np.mean([x for (x, _, _) in c])))

    ordered = []
    for col in cols:
        col_sorted = sorted(col, key=lambda x: x[1])
        ordered.extend([blk for (_, _, blk) in col_sorted])

    debug_log(f"Columns: {len(cols)} (threshold={col_threshold:.1f})")
    return ordered

def compute_fill_scores(thresh_image, bubbles, options):
    h, w = thresh_image.shape[:2]
    mask_kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))

    scores = []
    for idx, (cx, cy, bw, bh, contour, _) in enumerate(bubbles):
        mask = np.zeros((h, w), dtype="uint8")
        cv2.drawContours(mask, [contour], -1, 255, -1)
        mask = cv2.erode(mask, mask_kernel, iterations=1)
        mask_area = cv2.countNonZero(mask)
        if mask_area <= 0:
            scores.append((0.0, idx))
            continue
        masked = cv2.bitwise_and(thresh_image, thresh_image, mask=mask)
        filled = cv2.countNonZero(masked)
        fill_ratio = float(filled) / float(mask_area)
        scores.append((fill_ratio, idx))

    scores_sorted = sorted(scores, key=lambda x: x[0], reverse=True)
    bubble_scores = {}
    for i, (ratio, _) in enumerate(sorted(scores, key=lambda x: x[1])):
        if i < len(options):
            bubble_scores[options[i]] = float(ratio)
    return scores_sorted, bubble_scores

def compute_fill_scores_from_circles(thresh_image, circles, options):
    """
    circles: list of (cx, cy, r) float tuples, sorted by X to match options order.
    Uses a smaller inner disk to avoid the bubble border.
    """
    h, w = thresh_image.shape[:2]
    scores = []

    for idx, (cx, cy, r) in enumerate(circles):
        inner_r = max(2, int(r * 0.45))
        mask = np.zeros((h, w), dtype="uint8")
        cv2.circle(mask, (int(round(cx)), int(round(cy))), inner_r, 255, -1)
        area = cv2.countNonZero(mask)
        if area <= 0:
            scores.append((0.0, idx))
            continue
        masked = cv2.bitwise_and(thresh_image, thresh_image, mask=mask)
        filled = cv2.countNonZero(masked)
        ratio = float(filled) / float(area)
        scores.append((ratio, idx))

    scores_sorted = sorted(scores, key=lambda x: x[0], reverse=True)
    bubble_scores = {}
    for i, (ratio, _) in enumerate(sorted(scores, key=lambda x: x[1])):
        if i < len(options):
            bubble_scores[options[i]] = float(ratio)
    return scores_sorted, bubble_scores

def compute_fill_scores_from_circles_gray(gray_image, circles, options):
    """
    Score each bubble by darkness in an annulus (avoids printed option letter in the center and border ring).
    Returns scores_sorted (desc) and bubble_scores mapping option->score.
    """
    h, w = gray_image.shape[:2]
    scores = []

    for idx, (cx, cy, r) in enumerate(circles):
        # Use a mid-annulus band to avoid the border ring (outer edge) and option letter (center).
        outer_r = max(3, int(r * 0.55))
        inner_r = max(2, int(r * 0.20))
        if outer_r <= inner_r:
            outer_r = inner_r + 1

        outer = np.zeros((h, w), dtype="uint8")
        inner = np.zeros((h, w), dtype="uint8")
        cv2.circle(outer, (int(round(cx)), int(round(cy))), outer_r, 255, -1)
        cv2.circle(inner, (int(round(cx)), int(round(cy))), inner_r, 255, -1)
        annulus = cv2.subtract(outer, inner)

        area = cv2.countNonZero(annulus)
        if area <= 0:
            scores.append((0.0, idx))
            continue

        mean_val = float(cv2.mean(gray_image, mask=annulus)[0])
        score = 1.0 - (mean_val / 255.0)
        scores.append((score, idx))

    scores_sorted = sorted(scores, key=lambda x: x[0], reverse=True)
    bubble_scores = {}
    for i, (score, _) in enumerate(sorted(scores, key=lambda x: x[1])):
        if i < len(options):
            bubble_scores[options[i]] = float(score)
    return scores_sorted, bubble_scores

def score_circle_relative(gray_image, circle):
    """
    Returns a relative darkness score by comparing the bubble's mid-band annulus to a local background ring.
    Unfilled bubbles tend to score near 0; filled bubbles score higher.
    """
    h, w = gray_image.shape[:2]
    cx, cy, r = circle

    # Bubble sample (center area where pencil mark appears)
    bub_outer = max(3, int(r * 0.70))  # Increased from 0.55 to capture more fill area
    bub_inner = max(2, int(r * 0.15))  # Slightly reduced to avoid letter center

    if bub_outer <= bub_inner:
        bub_outer = bub_inner + 1

    # Background sample (ring around bubble)
    bg_outer = max(bub_outer + 3, int(r * 1.25))   # Reduced from 1.35 to stay closer
    bg_inner = max(bub_outer + 1, int(r * 0.95))   # Moved closer to bubble edge
    if bg_outer <= bg_inner:
        bg_outer = bg_inner + 1

    def annulus_mean(inner_r, outer_r):
        outer = np.zeros((h, w), dtype="uint8")
        inner = np.zeros((h, w), dtype="uint8")
        cv2.circle(outer, (int(round(cx)), int(round(cy))), outer_r, 255, -1)
        cv2.circle(inner, (int(round(cx)), int(round(cy))), inner_r, 255, -1)
        ann = cv2.subtract(outer, inner)
        area = cv2.countNonZero(ann)
        if area <= 0:
            return None
        return float(cv2.mean(gray_image, mask=ann)[0])

    bubble_mean = annulus_mean(bub_inner, bub_outer)
    bg_mean = annulus_mean(bg_inner, bg_outer)
    if bubble_mean is None or bg_mean is None:
        return 0.0

    # Invert the logic: filled bubbles have LOWER pixel values (darker)
    # So we compare bubble darkness to background brightness
    # Normalize by dividing by the background mean to get relative darkness
    if bg_mean < 50:  # Very dark background, unreliable
        return 0.0
    
    # Calculate relative darkness: filled bubble is darker than background
    # Higher score = darker bubble compared to background
    diff = (bg_mean - bubble_mean) / max(bg_mean, 1.0)  # Relative difference
    return float(max(0.0, min(1.0, diff * 1.5)))  # Amplify by 1.5x for low-contrast scans

def detect_answers(image, gray, config):
    """
    ROI-aware multi-column question detection.
    """
    num_questions = int(config.get("numQuestions", 20))
    num_options = int(config.get("numOptions", 5))
    raw_options = config.get("options")
    if isinstance(raw_options, list) and len(raw_options) >= num_options:
        options = [str(x).upper() for x in raw_options[:num_options]]
    else:
        options = [chr(65 + i) for i in range(num_options)]

    question_range = config.get("questionRange")
    range_start = 1
    range_end = num_questions
    if isinstance(question_range, list) and len(question_range) == 2:
        try:
            range_start = max(1, int(question_range[0]))
            range_end = max(range_start, int(question_range[1]))
        except Exception:
            range_start, range_end = 1, num_questions

    desired_count = (range_end - range_start) + 1

    roi_cfg = config.get("answers_main") or None
    ih, iw = gray.shape[:2]
    if isinstance(roi_cfg, dict) and all(k in roi_cfg for k in ["x", "y", "w", "h"]):
        rx = int(float(roi_cfg["x"]) * iw)
        ry = int(float(roi_cfg["y"]) * ih)
        rw = int(float(roi_cfg["w"]) * iw)
        rh = int(float(roi_cfg["h"]) * ih)
        rx = max(0, min(rx, iw - 1))
        ry = max(0, min(ry, ih - 1))
        rw = max(1, min(rw, iw - rx))
        rh = max(1, min(rh, ih - ry))
    else:
        rx, ry, rw, rh = 0, 0, iw, ih

    roi = image[ry:ry+rh, rx:rx+rw]
    roi_gray = gray[ry:ry+rh, rx:rx+rw]

    debug_log(f"ROI px: x={rx}, y={ry}, w={rw}, h={rh}")

    # Threshold used only for contour-based fallback scoring.
    roi_blur = cv2.GaussianBlur(roi_gray, (5, 5), 0)
    thresh_image = cv2.threshold(roi_blur, 0, 255, cv2.THRESH_BINARY_INV | cv2.THRESH_OTSU)[1]

    circles = detect_bubble_circles(roi_gray)
    option_centers = None
    global_baseline = 0.0
    if circles:
        ordered_blocks, option_centers = build_rows_from_circles(circles, num_options)
        # If we somehow couldn't build enough rows, fallback to older block logic.
        if len(ordered_blocks) < max(5, int(desired_count * 0.5)):
            blocks = build_question_blocks_from_circles(circles, num_options)
            ordered_blocks = order_blocks_by_columns(blocks)

        baseline_scores = [score_circle_relative(roi_gray, c) for c in circles]
        global_baseline = float(np.median(baseline_scores)) if baseline_scores else 0.0
    else:
        # Fallback: contour-based bubble finding (less reliable on ring-only scans)
        bubbles, _ = find_all_bubbles(roi_gray)
        blocks = build_question_blocks(bubbles, num_options)
        ordered_blocks = order_blocks_by_columns(blocks)

    debug_roi = roi.copy()

    answers = []
    selected = ordered_blocks[(range_start - 1):range_end]
    for i in range(desired_count):
        q_index = range_start + i
        if i >= len(selected):
            answers.append({
                "index": q_index,
                "marked": None,
                "confidence": 0.0,
                "fillRatio": 0.0,
                "ambiguous": False,
                "bubbleScores": {}
            })
            continue

        blk = selected[i]

        if circles:
            # blk is a row: [ (cx,cy,r) | None ] * num_options
            bubble_scores = {}
            scores = []
            for opt_i in range(num_options):
                item = blk[opt_i] if opt_i < len(blk) else None
                if item is None:
                    s = 0.0
                else:
                    (cx, cy, r) = item
                    s = score_circle_relative(roi_gray, (cx, cy, r))
                bubble_scores[options[opt_i]] = float(s)
                scores.append((float(s), opt_i))
            scores_sorted = sorted(scores, key=lambda x: x[0], reverse=True)
        else:
            median_w, median_h = _median_size(blk)
            blk = _select_block_bubbles(blk, num_options, median_w, median_h)
            scores_sorted, bubble_scores = compute_fill_scores(thresh_image, blk, options)

        winner_ratio, winner_idx = scores_sorted[0] if scores_sorted else (0.0, 0)
        runner_ratio = scores_sorted[1][0] if len(scores_sorted) > 1 else 0.0

        MIN_FILL = max(0.03, global_baseline + 0.02) if circles else 0.08  # Lowered from 0.06/0.05 to 0.03/0.02
        MIN_DIFF = 0.04 if circles else 0.04  # Keep differential threshold
        MIN_MEDIAN_DELTA = 0.05 if circles else 0.06  # Slightly lowered


        marked_letter = None
        ambiguous = False
        if winner_ratio >= MIN_FILL:
            row_scores = [s for (s, _) in scores_sorted[:num_options]] if circles else [s for (s, _) in scores_sorted]
            row_median = float(np.median(row_scores)) if row_scores else 0.0
            if (winner_ratio - runner_ratio) < MIN_DIFF or (winner_ratio - row_median) < MIN_MEDIAN_DELTA:
                ambiguous = True
            else:
                marked_letter = options[winner_idx] if winner_idx < len(options) else None

        answers.append({
            "index": q_index,
            "marked": marked_letter,
            "confidence": float(winner_ratio) if marked_letter else 0.0,
            "fillRatio": float(winner_ratio),
            "ambiguous": bool(ambiguous),
            "bubbleScores": bubble_scores
        })

        # Draw debug boxes on ROI
        if circles:
            for opt_i in range(num_options):
                item = blk[opt_i] if opt_i < len(blk) else None
                if item is None:
                    continue
                cx, cy, r = item
                rr = max(3, int(r))
                color = (0, 255, 255)
                if marked_letter and opt_i < len(options) and options[opt_i] == marked_letter:
                    color = (0, 255, 0)
                elif ambiguous and winner_idx == opt_i:
                    color = (0, 0, 255)
                cv2.circle(debug_roi, (int(cx), int(cy)), rr, color, 2)
        else:
            for opt_i, (cx, cy, bw, bh, _, _) in enumerate(blk):
                r = max(3, int(min(bw, bh) / 2))
                color = (0, 255, 255)
                if marked_letter and opt_i < len(options) and options[opt_i] == marked_letter:
                    color = (0, 255, 0)
                elif ambiguous and winner_idx == opt_i:
                    color = (0, 0, 255)
                cv2.circle(debug_roi, (int(cx), int(cy)), r, color, 2)

    # Build full overlay (ROI rectangle + ROI debug)
    debug_full = image.copy()
    cv2.rectangle(debug_full, (rx, ry), (rx + rw, ry + rh), (255, 0, 0), 2)
    debug_full[ry:ry+rh, rx:rx+rw] = debug_roi

    marked_count = sum(1 for a in answers if a.get("marked"))
    cv2.putText(debug_full, f"Detected: {marked_count}/{desired_count}", (10, 30),
                cv2.FONT_HERSHEY_SIMPLEX, 0.9, (0, 255, 0), 2)

    meta = {
        "answersRoi": {
            "x": rx,
            "y": ry,
            "w": rw,
            "h": rh,
            "normalized": {
                "x": rx / float(iw),
                "y": ry / float(ih),
                "w": rw / float(iw),
                "h": rh / float(ih)
            }
        },
        "orderedBlocks": len(ordered_blocks),
        "range": [range_start, range_end],
        "options": options,
        "optionCentersX": option_centers,
        "baseline": global_baseline
    }

    return answers, debug_full, roi, debug_roi, meta

def main():
    try:
        if len(sys.argv) < 2:
            print(json.dumps({"error": "No image path provided"}))
            sys.exit(1)
        
        image_path = sys.argv[1]
        output_dir = sys.argv[3] if len(sys.argv) > 3 else None
        
        # Parse config
        config = {}
        if len(sys.argv) > 2:
            try:
                raw_config = sys.argv[2]
                if raw_config.startswith("'") and raw_config.endswith("'"):
                    raw_config = raw_config[1:-1]
                config = json.loads(raw_config) if raw_config else {}
            except Exception:
                config = {}
        
        if not os.path.exists(image_path):
            print(json.dumps({"error": f"Image not found: {image_path}"}))
            sys.exit(1)
        
        image = cv2.imread(image_path)
        if image is None:
            print(json.dumps({"error": "Failed to load image"}))
            sys.exit(1)
        
        # Preprocess
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8,8))
        gray = clahe.apply(gray)
        
        blurred = cv2.GaussianBlur(gray, (5, 5), 0)
        edged = cv2.Canny(blurred, 75, 200)
        kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (5, 5))
        edged = cv2.morphologyEx(edged, cv2.MORPH_CLOSE, kernel)
        
        # Try document detection
        doc_cnt = find_document_contour(edged)
        
        if doc_cnt is not None:
            warped = four_point_transform(image, doc_cnt.reshape(4, 2))
            warped_gray = four_point_transform(gray, doc_cnt.reshape(4, 2))
        else:
            warped = image
            warped_gray = gray
        
        answers, debug_overlay, answers_roi, answers_debug_roi, meta = detect_answers(warped, warped_gray, config)
        
        # Encode overlay
        ret, buffer = cv2.imencode('.jpg', debug_overlay, [cv2.IMWRITE_JPEG_QUALITY, 85])
        overlay_b64 = base64.b64encode(buffer).decode('utf-8')
        
        marked_count = sum(1 for a in answers if a.get("marked"))
        ambiguous_count = sum(1 for a in answers if a.get("ambiguous"))
        blank_count = max(0, len(answers) - marked_count - ambiguous_count)

        result = {
            "answers": answers,
            "summary": {
                "total": len(answers),
                "marked": marked_count,
                "blank": blank_count,
                "ambiguous": ambiguous_count
            },
            "overlayImage": f"data:image/jpeg;base64,{overlay_b64}",
            "meta": meta,
            "debug": {
                "documentDetected": doc_cnt is not None,
                "version": "v4-roi-multicolumn"
            }
        }

        if output_dir:
            os.makedirs(output_dir, exist_ok=True)
            try:
                with open(os.path.join(output_dir, "result.json"), "w", encoding="utf-8") as f:
                    json.dump(result, f, ensure_ascii=False, indent=2)
            except Exception:
                pass

            try:
                cv2.imwrite(os.path.join(output_dir, "warped.png"), warped)
            except Exception:
                pass

            try:
                cv2.imwrite(os.path.join(output_dir, "answers_roi.png"), answers_roi)
            except Exception:
                pass

            try:
                cv2.imwrite(os.path.join(output_dir, "roi_boxes.png"), debug_overlay)
                cv2.imwrite(os.path.join(output_dir, "preview.png"), debug_overlay)
            except Exception:
                pass

        print(json.dumps(result))
        sys.exit(0)
    
    except Exception as e:
        import traceback
        err_msg = traceback.format_exc()
        print(json.dumps({"error": str(e), "trace": err_msg}))
        sys.exit(1)

if __name__ == "__main__":
    main()
