import { useMemo } from "react";

/**
 * ContextHeader - Sticky header showing current selection context
 * 
 * Props:
 * - courses: array - List of courses
 * - selectedCourseId: string|number - Currently selected course ID
 * - onCourseChange: function - Called when course selection changes
 * - exams: array - List of exams for selected course
 * - selectedExamId: string|number - Currently selected exam ID
 * - onExamChange: function - Called when exam selection changes
 * - examStatus?: string - Exam status (draft/published)
 * - sebRequired?: boolean - Whether SEB is required
 */
export default function ContextHeader({
    courses = [],
    selectedCourseId,
    onCourseChange,
    exams = [],
    selectedExamId,
    onExamChange,
    examStatus,
    sebRequired,
}) {
    const selectedCourse = useMemo(
        () => courses.find((c) => String(c.id) === String(selectedCourseId)),
        [courses, selectedCourseId]
    );

    const selectedExam = useMemo(
        () => exams.find((e) => String(e.id) === String(selectedExamId)),
        [exams, selectedExamId]
    );

    return (
        <div className="context-header">
            <div className="context-header__breadcrumb">
                {/* Course Selector */}
                <div className="context-header__item">
                    <span className="context-header__label">Course</span>
                    <select
                        className="context-header__select"
                        value={selectedCourseId || ""}
                        onChange={(e) => onCourseChange(e.target.value)}
                        aria-label="Select course"
                    >
                        <option value="" disabled>
                            Select course...
                        </option>
                        {courses.map((course) => (
                            <option key={course.id} value={course.id}>
                                {course.title}
                            </option>
                        ))}
                    </select>
                </div>

                {/* Arrow separator */}
                {selectedCourseId && (
                    <span className="context-header__arrow" aria-hidden="true">→</span>
                )}

                {/* Exam Selector */}
                {selectedCourseId && (
                    <div className="context-header__item">
                        <span className="context-header__label">Exam</span>
                        <select
                            className="context-header__select"
                            value={selectedExamId || ""}
                            onChange={(e) => onExamChange(e.target.value)}
                            aria-label="Select exam"
                            disabled={exams.length === 0}
                        >
                            <option value="">
                                {exams.length === 0 ? "No exams" : "Select exam..."}
                            </option>
                            {exams.map((exam) => (
                                <option key={exam.id} value={exam.id}>
                                    {exam.title || exam.name}
                                </option>
                            ))}
                        </select>
                    </div>
                )}

                {/* Arrow separator */}
                {selectedExamId && (
                    <span className="context-header__arrow" aria-hidden="true">→</span>
                )}

                {/* Status Badges */}
                {selectedExamId && (
                    <div className="context-header__status">
                        <span className={`status ${examStatus === "published" ? "ok" : "warn"}`}>
                            {examStatus === "published" ? "Published" : "Draft"}
                        </span>
                        {sebRequired && (
                            <span className="pill neutral">SEB Required</span>
                        )}
                    </div>
                )}
            </div>

            {/* Quick info when exam selected */}
            {selectedExam && (
                <div className="context-header__info">
                    <span className="context-header__detail">
                        Duration: {selectedExam.duration ?? "—"} min
                    </span>
                </div>
            )}
        </div>
    );
}
