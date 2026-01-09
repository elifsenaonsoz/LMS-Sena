
import cv2
import numpy as np
import sys
import json

def optimize_grid(image_path):
    img = cv2.imread(image_path)
    if img is None:
        print("Error reading image")
        return

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    h_img, w_img = gray.shape
    
    # Invert binary to make ink white
    thresh = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, 
                                   cv2.THRESH_BINARY_INV, 51, 10)

    # We want to maximize the sum of pixels on the "Rings" of the bubbles
    # while ignoring the centers. Or simply: maximize alignment with detected circular contours.
    
    # Let's simplify:
    # 1. We know there are 3 columns. We focus on the first column (right half).
    # 2. We know there are 52 rows.
    # 3. We know there are 5 options (A-E).
    
    # Parameter Search Space (based on previous estimates)
    # x: 0.49 - 0.54
    # y: 0.12 - 0.16 (based on Visual check: green box was at 0.14 and cut Q3, so we need LOWER Y -> 0.10?? No, green box was 0.14 and started at Q3 implies 0.14 is too LOW down the page (Y increases downwards). So we need SMALLER Y. e.g. 0.09 or 0.10)
    # w: 0.12 - 0.16
    # h: 0.75 - 0.85 (Visual: Q1 at ~10%, Q52 at ~90%. Delta ~80%)
    
    best_score = -1
    best_rect = None
    
    # Sparse grid search first, then refine?
    # No, python is slow. Let's do a targeted search around educated guesses.
    
    # Guess 1: The header "Cevaplar" is around Y=0.08. Q1 starts at Y=0.10.
    # Q52 ends around Y=0.90.
    # ROI Height ~ 0.80.
    
    x_range = np.linspace(0.49, 0.53, 5) # 5 steps
    y_range = np.linspace(0.08, 0.13, 10) # 10 steps
    w_range = np.linspace(0.12, 0.15, 4) # 4 steps
    h_range = np.linspace(0.78, 0.85, 8) # 8 steps
    
    # Total iterations: 5*10*4*8 = 1600. Fast enough.
    
    rows = 52
    cols = 5
    
    print(f"Starting optimization on {w_img}x{h_img} image...")
    
    # Pre-calculate contours centers to speed up?
    # Better: Score = Count of how many expected grid centers fall inside actual white blobs (ink).
    # Actually, bubbles are white in 'thresh'. Centers are white (empty) or black (filled).
    # Rings are black (ink).
    # In inverted thresh: Rings are WHITE. Centers are BLACK (paper) or WHITE (filled).
    # This is tricky because unfilled bubbles have no center signal.
    
    # Better metric:
    # Measure the total intensity coverage of the EXPECTED GRID AREAS.
    # If the grid aligns with the bubbles, the "Box" of each option should contain high pixel intensity (ink).
    # And the spacing between them should contain low intensity.
    
    # Let's use simple correlation:
    # Extract ROI -> Resize to (cols*W_cell, rows*H_cell) -> Compare with ideal grid mask? Too complex.
    
    # Alternative:
    # Just look for the top bubble of Q1 and bottom bubble of Q52 using classic detection, 
    # then interpolate.
    
    # Let's try detection again but focused narrowly on the ROI hypothesis.
    roi_crop = gray[:, int(w_img * 0.45):int(w_img*0.65)] # coarsely crop col 1 region
    
    # Blur and simple threshold
    blur = cv2.GaussianBlur(roi_crop, (5,5), 0)
    _, bin_img = cv2.threshold(blur, 100, 255, cv2.THRESH_BINARY_INV)
    
    contours, _ = cv2.findContours(bin_img, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    
    bubbles = []
    for cnt in contours:
        x, y, bw, bh = cv2.boundingRect(cnt)
        asp = bw/bh
        area = bw*bh
        # Filter typical bubble size relative to crop
        if 0.7 < asp < 1.4 and area > 100 and area < 5000:
            # Shift x back
            bubbles.append((x + int(w_img * 0.45), y, bw, bh))
            
    bubbles.sort(key=lambda b: b[1]) # Sort by Y
    
    if not bubbles:
        print("No bubbles found in opt.")
        return

    # User says 1..52.
    # Find topmost bubble group (Row 1)
    # Find bottommost bubble group (Row 52)
    
    # Filter bubbles that are aligned in X (forming the column)
    # Take median X
    med_x = np.median([b[0] for b in bubbles])
    col_bubbles = [b for b in bubbles if abs(b[0] - med_x) < w_img * 0.05]
    
    if len(col_bubbles) < 50:
        print(f"Only found {len(col_bubbles)} bubbles in column. Might be insufficient.")
        
    # Topmost (Q1)
    min_y = min(b[1] for b in col_bubbles)
    min_b = [b for b in col_bubbles if b[1] == min_y][0]
    
    # Bottommost (Q52)
    max_y = max(b[1] for b in col_bubbles)
    max_b = [b for b in col_bubbles if b[1] == max_y][0]
    
    # Leftmost X of the column
    min_x = min(b[0] for b in col_bubbles)
    # Rightmost X
    max_x = max(b[0]+b[2] for b in col_bubbles)
    
    # Calculate exact ROI
    # Add padding
    pad_y = (max_b[3] * 0.5) 
    pad_x = (min_b[2] * 0.5)
    
    final_y = max(0, min_y - pad_y)
    final_h_px = (max_y + max_b[3] + pad_y) - final_y
    
    final_x = max(0, min_x - pad_x)
    final_w_px = (max_x - min_x) + (pad_x * 2) # Should cover A to E
    
    # Verify Width covers 5 bubbles
    # Heuristic: Height / 52 lines.
    avg_h = final_h_px / 52
    print(f"Avg Row Height: {avg_h:.2f}px")
    
    nx = final_x / w_img
    ny = final_y / h_img
    nw = final_w_px / w_img
    nh = final_h_px / h_img
    
    print("-" * 30)
    print("OPTIMIZED RESULTS:")
    print(f'"answers_main": {{ "x": {nx:.4f}, "y": {ny:.4f}, "w": {nw:.4f}, "h": {nh:.4f} }}')
    print("-" * 30)
    
    # Visualize
    debug = img.copy()
    cv2.rectangle(debug, (int(final_x), int(final_y)), 
                         (int(final_x+final_w_px), int(final_y+final_h_px)), (255,0,0), 3)
    cv2.imwrite("debug_optimized.jpg", debug)

if __name__ == "__main__":
    if len(sys.argv) > 1:
        optimize_grid(sys.argv[1])
