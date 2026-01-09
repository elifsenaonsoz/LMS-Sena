import { useState, useEffect } from "react";

/**
 * CollapsibleSection - A card-based section that can expand/collapse
 * 
 * Props:
 * - id: string - Unique identifier for localStorage persistence
 * - title: string - Section title
 * - subtitle?: string - Optional helper text below title
 * - step?: number - Optional step number (shows "STEP X of 3")
 * - defaultExpanded?: boolean - Initial state (default: true)
 * - children: ReactNode - Section content
 * - headerRight?: ReactNode - Optional content on right side of header
 * - className?: string - Additional CSS classes
 */
export default function CollapsibleSection({
    id,
    title,
    subtitle,
    step,
    defaultExpanded = true,
    children,
    headerRight,
    className = "",
}) {
    const storageKey = `section-collapsed-${id}`;

    const [isExpanded, setIsExpanded] = useState(() => {
        if (typeof localStorage !== "undefined") {
            const saved = localStorage.getItem(storageKey);
            if (saved !== null) {
                return saved !== "true"; // stored as collapsed state
            }
        }
        return defaultExpanded;
    });

    useEffect(() => {
        if (typeof localStorage !== "undefined") {
            localStorage.setItem(storageKey, (!isExpanded).toString());
        }
    }, [isExpanded, storageKey]);

    const toggle = () => setIsExpanded((prev) => !prev);

    return (
        <section className={`collapsible-section ${isExpanded ? "expanded" : "collapsed"} ${className}`}>
            <button
                type="button"
                className="collapsible-section__header"
                onClick={toggle}
                aria-expanded={isExpanded}
                aria-controls={`section-content-${id}`}
            >
                <div className="collapsible-section__header-left">
                    <span className="collapsible-section__chevron" aria-hidden="true">
                        {isExpanded ? "▼" : "▶"}
                    </span>
                    <div className="collapsible-section__title-group">
                        <h2 className="collapsible-section__title">{title}</h2>
                        {subtitle && (
                            <p className="collapsible-section__subtitle">{subtitle}</p>
                        )}
                    </div>
                </div>
                <div className="collapsible-section__header-right">
                    {step && (
                        <span className="collapsible-section__step">
                            STEP {step} of 3
                        </span>
                    )}
                    {headerRight}
                </div>
            </button>

            <div
                id={`section-content-${id}`}
                className="collapsible-section__content"
                hidden={!isExpanded}
            >
                {children}
            </div>
        </section>
    );
}
