
import cv2
import numpy as np
import json
import sys
import os
from .utils import find_markers_v3, four_point_transform

def scan_omr(image_path, template_path, output_dir="output"):
    # 0. Setup
    if not os.path.exists(output_dir):
        os.makedirs(output_dir)
        
    debug_path = os.path.join(output_dir, "debug_overlay.png")
    warped_path = os.path.join(output_dir, "warped.png")
    result_path = os.path.join(output_dir, "result.json")

    # 1. Load Image
    img = cv2.imread(image_path)
    if img is None:
        return {"error": "Image not found"}
    
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

    # 2. Load Template
    with open(template_path, "r") as f:
        template = json.load(f)
        
    dest_w = template["width"]
    dest_h = template["height"]
    
    # 3. Find Markers
    markers = find_markers_v3(gray, debug=True)
    if markers is None:
        return {"error": "Calibration markers not found. Keep strict lighting and flat paper."}
        
    # 4. Warp
    warped, M = four_point_transform(img, markers, dest_w, dest_h)
    cv2.imwrite(warped_path, warped)
    
    warped_gray = cv2.cvtColor(warped, cv2.COLOR_BGR2GRAY)
    
    # 5. Calculate Ink Threshold (Auto-Otsu on warped image)
    # We want a threshold that separates empty bubbles from marked ones.
    # Otsu on the whole page is decent.
    otsu_val, _ = cv2.threshold(warped_gray, 0, 255, cv2.THRESH_BINARY_INV | cv2.THRESH_OTSU)
    # A marked bubble is significantly darker.
    # We will count pixels darker than (otsu_val * 0.7) to allow for some light marks
    # Actually, simpler: just count pixels < otsu_val
    
    answers = []
    
    # Draw debug on color warped
    debug_img = warped.copy()
    
    # 6. Iterate Questions
    for q in template["questions"]:
        q_idx = q["id"]
        q_scores = {}
        
        # Analyze each option (A, B, C...)
        for opt in q["options"]:
            label = opt["label"]
            cx, cy, r = int(opt["x"]), int(opt["y"]), int(opt["r"])
            
            # Mask
            mask = np.zeros(warped_gray.shape, dtype="uint8")
            cv2.circle(mask, (cx, cy), r, 255, -1)
            
            # Count ink pixels
            # A pixel is "ink" if it is darker than otsu_val
            # (i.e. intensity < otsu_val)
            roi = warped_gray[cy-r:cy+r, cx-r:cx+r]
            roi_mask = mask[cy-r:cy+r, cx-r:cx+r]
            
            # Safe ROI check
            if roi.size == 0: continue
            
            # Mean intensity (lower is darker/more ink)
            mean_val = cv2.mean(warped_gray, mask=mask)[0]
            
            # Score: Invert intensity (255 - mean). Higher is more ink.
            score = 255 - mean_val
            q_scores[label] = score
            
            # Visualization
            cv2.circle(debug_img, (cx, cy), r, (0, 255, 0), 1)
            cv2.putText(debug_img, f"{int(score)}", (cx-10, cy), cv2.FONT_HERSHEY_SIMPLEX, 0.3, (0,0,255), 1)

        # Determine Selection
        # Simple heuristic: Max score wins, but must be > threshold
        if not q_scores:
            continue
            
        sorted_opts = sorted(q_scores.items(), key=lambda x: x[1], reverse=True)
        best_label, best_score = sorted_opts[0]
        second_label, second_score = sorted_opts[1] if len(sorted_opts) > 1 else (None, 0)
        
        # Absolute threshold (empty bubble is ~20-30 score, marked > 100 often)
        # Relies on lighting.
        # Better: Ratio.
        
        marked = None
        ambiguous = False
        
        # Dynamic Threshold: Average of min and max?
        # Or hardcoded "Darkness"
        # Let's say if best_score > 1.3 * second_score (significant difference)
        # AND best_score > 60 (absolute minimum noise floor)
        
        noise_floor = 60 # Tunable
        
        if best_score > noise_floor:
            if best_score > (second_score + 30): # Clear winner
                marked = best_label
                # Green fill
                opt = next(o for o in q["options"] if o["label"] == marked)
                cv2.circle(debug_img, (int(opt["x"]), int(opt["y"])), int(opt["r"]), (0, 255, 0), -1)
            else:
                ambiguous = True
                # Orange fill
                opt = next(o for o in q["options"] if o["label"] == best_label)
                cv2.circle(debug_img, (int(opt["x"]), int(opt["y"])), int(opt["r"]), (0, 165, 255), -1)
        
        answers.append({
            "question": q_idx,
            "marked": marked,
            "ambiguous": ambiguous,
            "scores": q_scores
        })

    cv2.imwrite(debug_path, debug_img)
    
    result = {
        "status": "success",
        "total_questions": len(answers),
        "results": answers
    }
    
    with open(result_path, "w") as f:
        json.dump(result, f, indent=2)
        
    print(json.dumps(result))
    return result

if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: python -m backend.omr_core.scan <img_path> <template_path>")
        sys.exit(1)
        
    scan_omr(sys.argv[1], sys.argv[2], "output")
