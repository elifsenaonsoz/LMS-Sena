#!/usr/bin/env python3
"""
OMR Acceptance Test
Tests that OMR worker detects at least some marked answers (Marked > 0)
"""
import subprocess
import json
import sys

TEST_IMAGE = "../fixtures/optik_sample.jpg"
CONFIG = '{"numQuestions":25,"numOptions":5}'

def run_omr_test():
    try:
        result = subprocess.run(
            ["python3", "backend/omrNEW/worker.py", TEST_IMAGE, CONFIG],
            capture_output=True,
            text=True,
            timeout=30
        )
        
        if result.returncode != 0:
            print(f"FAIL: Worker exited with code {result.returncode}")
            print(result.stderr)
            return False
        
        # Parse last line as JSON
        lines = result.stdout.strip().split('\n')
        data = json.loads(lines[-1])
        
        answers = data.get('answers', [])
        marked_count = sum(1 for a in answers if a.get('marked'))
        blank_count = sum(1 for a in answers if not a.get('marked'))
        
        print(f"OMR Test Results:")
        print(f"  Marked: {marked_count}")
        print(f"  Blank: {blank_count}")
        print(f"  Total: {len(answers)}")
        
        # Acceptance criteria: At least 1 marked answer (regression fix)
        if marked_count > 0:
            print("PASS: OMR detecting marked answers correctly")
            return True
        else:
            print("FAIL: OMR not detecting any marks (regression!)")
            return False
            
    except Exception as e:
        print(f"FAIL: Test error: {e}")
        return False

if __name__ == "__main__":
    success = run_omr_test()
    sys.exit(0 if success else 1)
