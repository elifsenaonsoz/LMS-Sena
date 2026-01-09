
import cv2
import numpy as np
import sys

def diagnose(img_path):
    print(f"Reading {img_path}")
    img = cv2.imread(img_path)
    if img is None:
        print("Failed to read image")
        sys.exit(1)
        
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    h, w = gray.shape
    img_area = h * w
    print(f"Dimensions: {w}x{h}, Area: {img_area}")
    
    # Otsu
    otsu_thresh_val, thresh = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY_INV | cv2.THRESH_OTSU)
    print(f"Otsu Threshold Value: {otsu_thresh_val}")
    
    # CC
    num_labels, labels, stats, centroids = cv2.connectedComponentsWithStats(thresh, 4, cv2.CV_32S)
    print(f"Found {num_labels} components. Listing significant ones (>0.01% area):")
    
    candidates = []
    
    for i in range(1, num_labels):
        area = stats[i, cv2.CC_STAT_AREA]
        x = stats[i, cv2.CC_STAT_LEFT]
        y = stats[i, cv2.CC_STAT_TOP]
        w_box = stats[i, cv2.CC_STAT_WIDTH]
        h_box = stats[i, cv2.CC_STAT_HEIGHT]
        cx, cy = centroids[i]
        
        ratio = area / img_area * 100
        if ratio > 0.01:
            print(f"ID {i}: Area={area} ({ratio:.4f}%), Center=({cx:.1f}, {cy:.1f}), Box=[{x},{y},{w_box},{h_box}]")
            candidates.append((cx, cy, area))
            
    # Visualize
    debug = img.copy()
    for (cx, cy, a) in candidates:
        cv2.circle(debug, (int(cx), int(cy)), 5, (0,0,255), -1)
        
    cv2.imwrite("diagnose_markers.png", debug)

if __name__ == "__main__":
    diagnose(sys.argv[1])
