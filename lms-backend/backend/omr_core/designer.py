
import cv2
import numpy as np
import json
import sys
import os
from .utils import find_markers_v3, four_point_transform

    # 3. Sort into Grid - Custom Clustering (No sklearn)
    
    circles_pts = np.array([[c[0], c[1]] for c in circles_list])
    
    def cluster_1d(values, expected_k=None, gap_threshold=10):
        # Sort
        values = sorted(values)
        clusters = []
        if not values: return []
        
        current_cluster = [values[0]]
        for v in values[1:]:
            if v - current_cluster[-1] > gap_threshold:
                # Gap detected, finish cluster
                clusters.append(sum(current_cluster) / len(current_cluster))
                current_cluster = [v]
            else:
                current_cluster.append(v)
        clusters.append(sum(current_cluster) / len(current_cluster))
        
        return sorted(clusters)

    # Cluster X (Columns)
    # Bubbles are ~15px radius, spacing maybe 30px. Gap threshold 20 seems safe.
    x_centers = cluster_1d(circles_pts[:, 0], gap_threshold=20)
    print(f"Found {len(x_centers)} columns (Expected ~15)")
    
    # Cluster Y (Rows)
    y_centers = cluster_1d(circles_pts[:, 1], gap_threshold=15)
    print(f"Found {len(y_centers)} rows (Expected ~52)")
    
    # Force alignment if close to expected count
    # (Optional: Logic to interpolate missing rows if we found e.g. 51 but expected 52)
    
    # Visualization
    debug_img = warped.copy()
    
    # Generate Grid
    questions = []
    
    # Blocks definition: [start_col_idx, end_col_idx] (inclusive)
    # We expect 15 columns total for 156 questions (3 blocks of 5 cols)
    blocks = [
        range(0, 5),   # Block 1
        range(5, 10),  # Block 2
        range(10, 15)  # Block 3
    ]
    
    # Validation
    if len(x_centers) < 15:
        print("Warning: Found fewer than 15 columns. Grid may be incomplete.")
    if len(y_centers) < 52:
        print("Warning: Found fewer than 52 rows. Grid may be incomplete.")
        
    OPTIONS = ['A', 'B', 'C', 'D', 'E']
    q_counter = 1
    
    for block_cols in blocks:
        for r_idx in range(len(y_centers)): 
            # Limit to 52 rows per block if we found more (e.g. noise)
            if r_idx >= 52: break
            
            q_opts = []
            
            for i, c_idx in enumerate(block_cols):
                if c_idx >= len(x_centers): continue
                
                # Use Cluster Center geometry (Clean Grid)
                grid_x = int(x_centers[c_idx])
                grid_y = int(y_centers[r_idx])
                
                radius = 12 
                
                q_opts.append({
                    "label": OPTIONS[i] if i < 5 else "?",
                    "x": grid_x,
                    "y": grid_y,
                    "r": radius
                })
                
                cv2.circle(debug_img, (grid_x, grid_y), 2, (0, 0, 255), -1)
            
            # Only add if we have 5 options (valid row)
            if len(q_opts) == 5:
                questions.append({
                    "id": q_counter,
                    "options": q_opts
                })
                q_counter += 1

    cv2.imwrite("designer_debug.png", debug_img)
    
    # Ensure dir
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    
    template = {
        "name": "Auto-Generated Form 156",
        "width": DEST_W,
        "height": DEST_H,
        "questions": questions
    }
    
    with open(output_path, "w") as f:
        json.dump(template, f, indent=2)
        
    print(f"Template saved to {output_path} with {len(questions)} questions.")

if __name__ == "__main__":
    design_template(sys.argv[1], sys.argv[2])
