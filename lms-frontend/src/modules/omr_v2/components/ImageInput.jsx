/**
 * OMR V2 - ImageInput Component
 * Dosya yükleme, kamera ve drag-drop desteği
 */

import { useState, useRef, useCallback } from 'react';

/**
 * @param {Object} props
 * @param {function(File[]): void} props.onImagesSelected
 * @param {boolean} props.disabled
 * @param {boolean} props.multiple
 */
export default function ImageInput({ onImagesSelected, disabled = false, multiple = true }) {
    const [dragActive, setDragActive] = useState(false);
    const [previews, setPreviews] = useState([]);
    const fileInputRef = useRef(null);

    const handleFiles = useCallback((files) => {
        const imageFiles = Array.from(files).filter(f =>
            f.type.startsWith('image/') || f.type === 'application/pdf'
        );

        if (imageFiles.length === 0) return;

        // Preview oluştur
        const newPreviews = imageFiles.map(file => ({
            name: file.name,
            url: URL.createObjectURL(file),
            file
        }));

        setPreviews(prev => [...prev, ...newPreviews]);
        onImagesSelected(imageFiles);
    }, [onImagesSelected]);

    const handleDrag = useCallback((e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.type === 'dragenter' || e.type === 'dragover') {
            setDragActive(true);
        } else if (e.type === 'dragleave') {
            setDragActive(false);
        }
    }, []);

    const handleDrop = useCallback((e) => {
        e.preventDefault();
        e.stopPropagation();
        setDragActive(false);

        if (disabled) return;

        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            handleFiles(e.dataTransfer.files);
        }
    }, [disabled, handleFiles]);

    const handleChange = useCallback((e) => {
        if (e.target.files && e.target.files.length > 0) {
            handleFiles(e.target.files);
        }
    }, [handleFiles]);

    const removePreview = useCallback((index) => {
        setPreviews(prev => {
            const newPreviews = [...prev];
            URL.revokeObjectURL(newPreviews[index].url);
            newPreviews.splice(index, 1);
            return newPreviews;
        });
    }, []);

    const clearAll = useCallback(() => {
        previews.forEach(p => URL.revokeObjectURL(p.url));
        setPreviews([]);
    }, [previews]);

    return (
        <div className="omr-image-input">
            <div
                className={`omr-dropzone ${dragActive ? 'active' : ''} ${disabled ? 'disabled' : ''}`}
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
                onClick={() => !disabled && fileInputRef.current?.click()}
            >
                <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.pdf"
                    multiple={multiple}
                    onChange={handleChange}
                    disabled={disabled}
                    style={{ display: 'none' }}
                />

                <div className="omr-dropzone-content">
                    <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                        <polyline points="17,8 12,3 7,8" />
                        <line x1="12" y1="3" x2="12" y2="15" />
                    </svg>
                    <p className="omr-dropzone-title">
                        Görüntüleri sürükleyip bırakın veya tıklayın
                    </p>
                    <p className="omr-dropzone-subtitle">
                        PNG, JPG, TIFF veya PDF (çoklu sayfa desteklenir)
                    </p>
                </div>
            </div>

            {previews.length > 0 && (
                <div className="omr-previews">
                    <div className="omr-previews-header">
                        <span>{previews.length} görüntü seçildi</span>
                        <button
                            type="button"
                            className="omr-btn-text"
                            onClick={clearAll}
                            disabled={disabled}
                        >
                            Tümünü Temizle
                        </button>
                    </div>
                    <div className="omr-preview-grid">
                        {previews.map((preview, index) => (
                            <div key={index} className="omr-preview-item">
                                <img src={preview.url} alt={preview.name} />
                                <button
                                    type="button"
                                    className="omr-preview-remove"
                                    onClick={() => removePreview(index)}
                                    disabled={disabled}
                                >
                                    ×
                                </button>
                                <span className="omr-preview-name">{preview.name}</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
