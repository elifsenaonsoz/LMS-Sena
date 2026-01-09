import React from 'react';
import { useTranslation } from 'react-i18next';
import './AssessmentChecks.css';

export default function PlagiarismReport({ report }) {
    const { t } = useTranslation();

    if (!report) return null;

    const getScoreColor = (score) => {
        if (score < 20) return 'green';
        if (score < 50) return 'orange';
        return 'red';
    };

    return (
        <div className="plagiarism-report">
            <div className="plagiarism-header">
                <h4>{t('assessment.plagiarismReport', 'Benzerlik Raporu')}</h4>
                <span className={`plagiarism-score score-${getScoreColor(report.score)}`}>
                    %{report.score}
                </span>
            </div>
            <div className="plagiarism-details">
                {report.matches && report.matches.length > 0 ? (
                    <ul>
                        {report.matches.map((match, idx) => (
                            <li key={idx}>
                                <span className="source-name">{match.source}</span>
                                <span className="match-percent">%{match.percent}</span>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p>{t('assessment.noMatches', 'Önemli bir benzerlik bulunamadı.')}</p>
                )}
            </div>
        </div>
    );
}
