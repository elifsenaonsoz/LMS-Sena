
import cv2
import numpy as np
import sys

def analyze_precise(path):
    img = cv2.imread(path)
    if img is None:
        print("Error: Could not read image")
        return

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    h, w = gray.shape
    print(f"Image: {w}x{h}")

    # Use adaptive thresholding to handle lighting variations better
    thresh = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, 
                                   cv2.THRESH_BINARY_INV, 51, 10)

    # Find contours
    contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    
    bubbles = []
    # Dynamic size filter
    min_area = (w * h) / 30000  # tighter lower bound
    max_area = (w * h) / 2000   # tighter upper bound
    
    debug = img.copy()
    
    for cnt in contours:
        area = cv2.contourArea(cnt)
        if min_area < area < max_area:
            x, y, bw, bh = cv2.boundingRect(cnt)
            aspect = bw / float(bh)
            if 0.7 < aspect < 1.3: # Roughly circular
                # Center point
                cx = x + bw/2
                cy = y + bh/2
                # We expect answers to be in the right half (x > 0.45*w)
                if cx > (w * 0.40): 
                    bubbles.append((x, y, bw, bh))
                    cv2.rectangle(debug, (x,y), (x+bw, y+bh), (0,255,0), 1)

    print(f"Total bubbles found in right half: {len(bubbles)}")
    
    if not bubbles:
        print("No bubbles found.")
        return

    # Sort bubbles by X to find the first column
    bubbles.sort(key=lambda b: b[0])
    
    # Take the leftmost cluster (First Answer Column)
    # The first question bubbles (A,B,C,D,E) should be roughly at same X
    # Let's take the first 50 bubbles and look at their X distribution
    # Actually, we can just cluster by X
    
    first_col_x = bubbles[0][0]
    col_width_est = bubbles[0][2] * 7 # 5 bubbles + spaces roughly
    
    col1_bubbles = [b for b in bubbles if b[0] < (first_col_x + col_width_est)]
    
    print(f"Bubbles in First Column Group: {len(col1_bubbles)}")
    
    if not col1_bubbles:
        print("Failed to isolate Col 1")
        return

    # Now find extremes of Col 1
    min_x = min(b[0] for b in col1_bubbles)
    max_x = max(b[0]+b[2] for b in col1_bubbles)
    min_y = min(b[1] for b in col1_bubbles)
    max_y = max(b[1]+b[3] for b in col1_bubbles)
    
    # Calculate padding (relative to bubble size)
    avg_bw = sum(b[2] for b in col1_bubbles) / len(col1_bubbles)
    avg_bh = sum(b[3] for b in col1_bubbles) / len(col1_bubbles)
    
    # Pad by half a bubble size to be safe
    pad_x = avg_bw * 0.6
    pad_y = avg_bh * 0.6
    
    roi_x = max(0, min_x - pad_x)
    roi_y = max(0, min_y - pad_y)
    roi_w = (max_x - min_x) + (pad_x * 2)
    roi_h = (max_y - min_y) + (pad_y * 2)
    
    # Evaluate estimated rows
    height = roi_h
    # Each row is approx avg_bh + gap. 
    # Let's guess gap is roughly avg_bh/2 ??
    # Actually we can just count unique Y positions
    # Sort by Y
    col1_bubbles.sort(key=lambda b: b[1])
    # Cluster Y
    rows = 0
    last_y = -100
    for b in col1_bubbles:
        if abs(b[1] - last_y) > avg_bh * 0.5:
            rows += 1
            last_y = b[1]
            
    print(f"Estimated Rows in Col 1: {rows}")
    # Force 52 if we are close? User confirmed 52 on sheet.
    
    # Normalize
    nx = roi_x / w
    ny = roi_y / h
    nw = roi_w / w
    nh = roi_h / h

    print("-" * 30)
    print("PRECISE TEMPLATE CONFIG:")
    print(f'"answers_main": {{ "x": {nx:.4f}, "y": {ny:.4f}, "w": {nw:.4f}, "h": {nh:.4f} }}')
    print(f'"questionRange": [1, {rows}]')
    print("-" * 30)
    
    # Draw ROI
    cv2.rectangle(debug, (int(roi_x), int(roi_y)), (int(roi_x+roi_w), int(roi_y+roi_h)), (0, 0, 255), 4)
    cv2.imwrite("debug_precise_omr.jpg", debug)
    print("Saved debug_precise_omr.jpg")

if __name__ == "__main__":
    if len(sys.argv) > 1:
        analyze_precise(sys.argv[1])
