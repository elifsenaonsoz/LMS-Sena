
import cv2
import numpy as np
import sys

def analyze_image(path):
    img = cv2.imread(path)
    if img is None:
        print("Error: Could not read image")
        return

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    h, w = gray.shape
    print(f"Image Dimensions: {w}x{h}")

    # Focus on the right half where answers are likely located
    # Based on previous runs, ans start > x=400 (on 768 width) -> >50%
    roi_x_start = int(w * 0.45)
    roi_img = gray[:, roi_x_start:]
    
    # Threshold to find bubbles (black ink on white paper)
    # Inverse threshold: Bubbles become white, background black
    _, thresh = cv2.threshold(roi_img, 100, 255, cv2.THRESH_BINARY_INV)

    # Find contours
    contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    
    # Filter for bubble-like shapes
    bubbles = []
    min_area = (w * h) / 100000 # dynamic small area
    max_area = (w * h) / 1000   # dynamic large area
    
    debug_img = img.copy()

    for cnt in contours:
        area = cv2.contourArea(cnt)
        if area > min_area and area < max_area:
            x, y, bw, bh = cv2.boundingRect(cnt)
            aspect = bw / float(bh)
            if 0.8 < aspect < 1.2: # Circular
                # Shift x back to original image coordinates
                global_x = x + roi_x_start
                bubbles.append((global_x, y, bw, bh))
                cv2.rectangle(debug_img, (global_x, y), (global_x+bw, y+bh), (0,255,0), 1)

    print(f"Total separate bubble-like contours found: {len(bubbles)}")

    # Sort bubbles by Y primarily, then X
    # But we want to isolate columns.
    # Bin bubbles by X-coordinate to find columns.
    
    x_coords = [b[0] for b in bubbles]
    if not x_coords:
        print("No bubbles found!")
        return

    # Histogram of X coordinates
    hist, bin_edges = np.histogram(x_coords, bins=50)
    
    # Identify peaks in X (Columns)
    # We expect 3 major blocks of columns for the answers
    
    # Simple clustering of x-coordinates
    bubbles.sort(key=lambda k: k[0])
    
    columns = []
    current_col = []
    if bubbles:
        last_x = bubbles[0][0]
        for b in bubbles:
            if abs(b[0] - last_x) > (w * 0.05): # gap > 5% of width means new column group
                if current_col:
                    columns.append(current_col)
                current_col = []
            current_col.append(b)
            last_x = b[0]
        if current_col:
            columns.append(current_col)

    print(f"Found {len(columns)} potential column groups.")
    
    # Analyze the first column group (likely the FIRST answer column target)
    target_col = None
    
    # We want the first "dense" column group that looks like options (A-E)
    for i, col in enumerate(columns):
        if len(col) > 20: # arbitrary filter for noise
            target_col = col
            print(f"Selected Column Group {i+1} with {len(col)} bubbles as target.")
            break
            
    if not target_col:
        print("Could not isolate a valid answer column.")
        return

    # Now count ROWs in this column
    # Sort by Y
    target_col.sort(key=lambda k: k[1])
    
    # Group by Y (Rows) to account for A,B,C,D,E on same line
    rows = []
    current_row = []
    if target_col:
        last_y = target_col[0][1]
        for b in target_col:
            if abs(b[1] - last_y) > (h * 0.005): # small vertical gap = new row
                if current_row:
                    rows.append(current_row)
                current_row = []
            current_row.append(b)
            last_y = b[1]
        if current_row:
            rows.append(current_row)
            
    row_count = len(rows)
    print(f"Detected Rows (Questions) in First Column: {row_count}")
    
    # Calculate Bounding Box of this First Column Block
    min_x = min([b[0] for b in target_col])
    max_x = max([b[0]+b[2] for b in target_col])
    min_y = min([b[1] for b in target_col])
    max_y = max([b[1]+b[3] for b in target_col])
    
    # Verify option count (width of row)
    # Average items per row
    avg_opts = sum([len(r) for r in rows]) / len(rows) if rows else 0
    print(f"Average options per row: {avg_opts:.1f}")
    
    # Coordinates normalized
    norm_x = min_x / w
    norm_y = min_y / h
    norm_w = (max_x - min_x) / w
    norm_h = (max_y - min_y) / h
    
    # Add some padding to ROI
    pad_x = 0.015 # padding to ensure we capture edges
    pad_y = 0.005
    
    final_x = max(0, norm_x - pad_x)
    final_y = max(0, norm_y - pad_y)
    final_w = norm_w + (pad_x * 2)
    final_h = norm_h + (pad_y * 2)

    print("-" * 30)
    print("RECOMMENDED TEMPLATE SETTINGS:")
    print(f'"answers_main": {{ "x": {final_x:.4f}, "y": {final_y:.4f}, "w": {final_w:.4f}, "h": {final_h:.4f} }}')
    print(f'"questionRange": [1, {row_count}]')
    print("-" * 30)
    
    # Draw the calculated ROI on debug image
    cv2.rectangle(debug_img, 
                  (int(final_x*w), int(final_y*h)), 
                  (int((final_x+final_w)*w), int((final_y+final_h)*h)), 
                  (0, 0, 255), 3)
                  
    cv2.imwrite("debug_analysis_result.jpg", debug_img)
    print("Saved debug_analysis_result.jpg")

if __name__ == "__main__":
    if len(sys.argv) > 1:
        analyze_image(sys.argv[1])
