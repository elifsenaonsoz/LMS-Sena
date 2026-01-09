import React from 'react';
import { useTranslation } from 'react-i18next';
import './AssessmentChecks.css';

export default function RubricViewer({ rubric, readOnly = false }) {
    const { t } = useTranslation();

    if (!rubric) return <div className="rubric-empty">{t('assessment.noRubric', 'Değerlendirme kriteri bulunamadı.')}</div>;

    return (
        <div className="rubric-container">
            <h3>{t('assessment.rubricTitle', 'Puanlama Kriterleri (Rubrik)')}</h3>
            <table className="rubric-table">
                <thead>
                    <tr>
                        <th>{t('assessment.criteria', 'Kriter')}</th>
                        <th>{t('assessment.description', 'Açıklama')}</th>
                        <th>{t('assessment.points', 'Puan')}</th>
                    </tr>
                </thead>
                <tbody>
                    {rubric.criteria && rubric.criteria.map((criterion, idx) => (
                        <tr key={idx}>
                            <td>{criterion.name}</td>
                            <td>{criterion.description}</td>
                            <td>{criterion.points}</td>
                        </tr>
                    ))}
                </tbody>
                <tfoot>
                    <tr>
                        <td colSpan="2"><strong>{t('assessment.total', 'Toplam')}</strong></td>
                        <td><strong>{rubric.maxPoints}</strong></td>
                    </tr>
                </tfoot>
            </table>
        </div>
    );
}
