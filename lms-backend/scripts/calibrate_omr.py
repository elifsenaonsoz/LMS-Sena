
import cv2
import numpy as np
import sys

def find_roi(image_path):
    img = cv2.imread(image_path)
    if img is None:
        print("Failed to load image")
        return

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    h, w = gray.shape
    
    # Simple hardcoded visualization to help me (the agent) see where my guess falls
    # I'll create a debug image with my "best guess" rect based on the user's previous failure
    
    # Previous bad guess: x=0.43, w=0.155 (Targets Column 1)
    # Visual check of the uploaded image:
    # The sheet has markers in corners.
    # The answer block (3 cols) starts roughly at x=0.5 (middle) actually.
    # Column 1 header "Cevaplar" is around x=0.52
    
    # Let's try to detect vertical lines to find columns
    blur = cv2.GaussianBlur(gray, (5,5), 0)
    edges = cv2.Canny(blur, 50, 150)
    
    # Detect lines
    lines = cv2.HoughLinesP(edges, 1, np.pi/180, threshold=100, minLineLength=100, maxLineGap=10)
    
    debug = img.copy()
    
    # Filter for vertical lines in the right half
    verticals = []
    if lines is not None:
        for line in lines:
            x1, y1, x2, y2 = line[0]
            if abs(x1 - x2) < 5: # Vertical
                if x1 > w * 0.4: # Right side
                    cv2.line(debug, (x1, y1), (x2, y2), (0, 0, 255), 2)
                    verticals.append(x1)
    
    verticals.sort()
    
    print(f"Image W: {w}, H: {h}")
    if verticals:
        print(f"Detected vertical lines at X: {verticals}")
        
        # Try to find the "Cevaplar" box boundaries for Col 1
        # Generally Col 1 is between the first two strong verticals on the right
        # Let's say we identify groups
    
    # Manual estimation from "overfit" logic:
    # Inspecting the raw image uploaded_image_1_1767883979801.jpg
    # It shows 3 columns.
    # Col 1 (1-52): Starts wide.
    # From visual pixel counting on a typical 1000px wide image:
    # Left margin of Col 1 is roughly 50% (515px?)
    # Right margin of Col 1 is roughly 63% (640px?) -> Width ~13%
    
    # Let's propose a "Safe" ROI for Col 1 that covers markers A-E
    # X: 0.51, W: 0.13 seems plausible.
    
    # For the user, I will generate a grid of test ROIs and output them as an image
    # so I can see which one fits.
    
    # Test ROI 1 (Shifted Right): x=0.50, w=0.14
    cv2.rectangle(debug, (int(w*0.50), int(h*0.14)), (int(w*0.64), int(h*0.95)), (0, 255, 0), 2)
    
    # Test ROI 2 (Narrower): x=0.51, w=0.12
    cv2.rectangle(debug, (int(w*0.51), int(h*0.14)), (int(w*0.63), int(h*0.95)), (255, 0, 0), 2)

    cv2.imwrite("debug_calibration.jpg", debug)
    print("Saved debug_calibration.jpg")

if __name__ == "__main__":
    if len(sys.argv) > 1:
        find_roi(sys.argv[1])
