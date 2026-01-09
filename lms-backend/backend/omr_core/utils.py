
import cv2
import numpy as np

def order_points(pts):
    """
    Orders points: [TL, TR, BR, BL]
    """
    rect = np.zeros((4, 2), dtype="float32")
    s = pts.sum(axis=1)
    rect[0] = pts[np.argmin(s)] # TL
    rect[2] = pts[np.argmax(s)] # BR
    diff = np.diff(pts, axis=1)
    rect[1] = pts[np.argmin(diff)] # TR
    rect[3] = pts[np.argmax(diff)] # BL
    return rect

def four_point_transform(image, pts, dest_width, dest_height):
    """
    Warps image to exactly dest_width x dest_height using the provided 4 points.
    """
    rect = order_points(pts)
    dst = np.array([
        [0, 0],
        [dest_width - 1, 0],
        [dest_width - 1, dest_height - 1],
        [0, dest_height - 1]
    ], dtype="float32")
    
    M = cv2.getPerspectiveTransform(rect, dst)
    warped = cv2.warpPerspective(image, M, (dest_width, dest_height))
    return warped, M

def find_markers_v3(gray, debug=False):
    """
    Robustly finds 4 black square markers.
    Returns np.array([TL, TR, BR, BL]) or None.
    Assumption: Markers are black on white, roughly square, and located near corners.
    """
    h, w = gray.shape
    img_area = h * w
    
    # Invert: Markers become white
    # Use Otsu to separate ink from paper
    _, thresh = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY_INV | cv2.THRESH_OTSU)
    
    # Connected Components
    num_labels, labels, stats, centroids = cv2.connectedComponentsWithStats(thresh, 4, cv2.CV_32S)
    
    valid_candidates = []
    
    # Filter candidates
    for i in range(1, num_labels):
        area = stats[i, cv2.CC_STAT_AREA]
        
        # 1. Size Check: Must be significant but not huge (>0.01%, <2%)
        # Normal marker is ~300px for 1Mpx image (~0.03%)
        if area < (img_area * 0.0001) or area > (img_area * 0.02):
            continue
            
        x = stats[i, cv2.CC_STAT_LEFT]
        y = stats[i, cv2.CC_STAT_TOP]
        w_box = stats[i, cv2.CC_STAT_WIDTH]
        h_box = stats[i, cv2.CC_STAT_HEIGHT]
        
        # 2. Squareness Check
        aspect = float(w_box) / h_box
        if aspect < 0.7 or aspect > 1.3:
            continue
            
        # 3. Solidity Check (Area / BoundingBoxArea)
        # Markers are solid squares, so solidity should be high (>0.8)
        box_area = w_box * h_box
        solidity = float(area) / box_area
        if solidity < 0.80:
            continue
            
        valid_candidates.append(i)
        
    # We need exactly 4 markers, ideally one in each quadrant
    # But strictly speaking, they are TL, TR, BL, BR
    
    # Helper: specific quadrant search
    def find_best_in_quadrant(u_idxs, x_cond, y_cond):
        best_i = -1
        max_a = 0
        for i in u_idxs:
            cx, cy = centroids[i]
            if x_cond(cx) and y_cond(cy):
                # Pick largest valid marker in that region to avoid noise
                if stats[i, cv2.CC_STAT_AREA] > max_a:
                    max_a = stats[i, cv2.CC_STAT_AREA]
                    best_i = i
        return best_i

    # Quadrant Definitions (Relaxed: 40% boundaries to allow some shift)
    # TL: left 50%, top 50%
    tl_idx = find_best_in_quadrant(valid_candidates, lambda x: x < w*0.5, lambda y: y < h*0.5)
    tr_idx = find_best_in_quadrant(valid_candidates, lambda x: x > w*0.5, lambda y: y < h*0.5)
    bl_idx = find_best_in_quadrant(valid_candidates, lambda x: x < w*0.5, lambda y: y > h*0.5)
    br_idx = find_best_in_quadrant(valid_candidates, lambda x: x > w*0.5, lambda y: y > h*0.5)
    
    if tl_idx == -1 or tr_idx == -1 or bl_idx == -1 or br_idx == -1:
        if debug:
            print(f"Failed to find 4 markers. Found: TL={tl_idx}, TR={tr_idx}, BL={bl_idx}, BR={br_idx}")
        return None
        
    pts = np.array([
        centroids[tl_idx],
        centroids[tr_idx],
        centroids[br_idx],
        centroids[bl_idx]
    ], dtype="float32")
    
    return pts
