import React, { useEffect, useRef, useState } from 'react';
import { AtelierImage } from '../AtelierImage';
import { LoadingSpinner } from '../LoadingSpinner';
import type { Category, Product } from '../../types/atelier';

interface ProductFormModalProps {
  open: boolean;
  editingProduct: Product | null;
  defaultCategory?: Category;
  saving?: boolean;
  onClose: () => void;
  onSave: (payload: {
    name: string;
    category: Category;
    price: number;
    stock: number;
    tag: string;
    desc: string;
    fullDesc: string;
    craftsmanship: string;
    image: string;
    gallery: string[];
    sizes: string[];
    colors: { name: string; hex: string }[];
    isNew: boolean;
    featured: boolean;
    showroom: boolean;
  }) => void;
}

const SIZE_OPTIONS_BY_CAT: Record<Category, string[]> = {
  Apparel: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
  Dresses: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
  Shoes: ['36', '37', '38', '39', '40', '41', '42', '43', '44', '45', '46'],
  Watches: ['34mm', '36mm', '38mm', '40mm', '42mm', '44mm'],
  Bags: ['Mini', 'Small', 'Medium', 'Large', 'One Size'],
  Accessories: ['75cm', '90cm', '110cm', 'One Size'],
};

const DEFAULT_SELECTED_SIZES_BY_CAT: Record<Category, string[]> = {
  Apparel: ['XS', 'S', 'M', 'L', 'XL'],
  Dresses: ['XS', 'S', 'M', 'L', 'XL'],
  Shoes: ['38', '39', '40', '41', '42', '43', '44'],
  Watches: ['38mm', '42mm'],
  Bags: ['One Size'],
  Accessories: ['90cm', 'One Size'],
};

const SIZE_LABEL_BY_CAT: Record<Category, string> = {
  Apparel: 'Clothing Sizes',
  Dresses: 'Dress Sizes',
  Shoes: 'Shoe Sizes (EU)',
  Watches: 'Watch Case Sizes',
  Bags: 'Bag Sizes',
  Accessories: 'Accessory Sizes',
};

const PRESET_COLORS: { name: string; hex: string }[] = [
  { name: 'Emerald Green', hex: '#046A38' },
  { name: 'Jet Black', hex: '#141514' },
  { name: 'Soft Ivory', hex: '#F9F7F2' },
  { name: 'Champagne Gold', hex: '#C5A059' },
  { name: 'Burgundy Wine', hex: '#6B1D2F' },
  { name: 'Midnight Navy', hex: '#182945' },
  { name: 'Warm Cognac', hex: '#8B4A2B' },
];

const COLOR_KEYWORD_HEX: [string, string][] = [
  ['emerald', '#046A38'],
  ['forest', '#0D2E1D'],
  ['green', '#166534'],
  ['olive', '#556B2F'],
  ['sage', '#8FA382'],
  ['black', '#141514'],
  ['noir', '#141514'],
  ['charcoal', '#2B2D2C'],
  ['ivory', '#F9F7F2'],
  ['cream', '#F5EFE0'],
  ['white', '#FFFFFF'],
  ['gold', '#C5A059'],
  ['champagne', '#D4B475'],
  ['bronze', '#8C6239'],
  ['silver', '#C0C4C8'],
  ['grey', '#7A7F80'],
  ['gray', '#7A7F80'],
  ['burgundy', '#6B1D2F'],
  ['wine', '#722F37'],
  ['maroon', '#5C1824'],
  ['red', '#9E1B24'],
  ['crimson', '#991B1B'],
  ['pink', '#D88C9A'],
  ['rose', '#C97B84'],
  ['blush', '#E8B4B8'],
  ['navy', '#182945'],
  ['blue', '#214E8A'],
  ['cobalt', '#1E40AF'],
  ['purple', '#5B2C6F'],
  ['plum', '#4A235A'],
  ['brown', '#5C3A21'],
  ['cognac', '#8B4A2B'],
  ['tan', '#B98D63'],
  ['beige', '#D8C8B0'],
  ['sand', '#D4C2A5'],
  ['nude', '#D9B99B'],
  ['yellow', '#D4A017'],
  ['orange', '#C85A17'],
];

function inferHexFromColorName(colorName: string, fallbackHex: string): string {
  const lower = colorName.toLowerCase();
  for (const [keyword, hex] of COLOR_KEYWORD_HEX) {
    if (lower.includes(keyword)) return hex;
  }
  return fallbackHex;
}

async function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const maxDim = 960;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const ProductFormModal: React.FC<ProductFormModalProps> = ({
  open,
  editingProduct,
  defaultCategory = 'Apparel',
  saving = false,
  onClose,
  onSave,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<Category>(defaultCategory);
  const [price, setPrice] = useState('4500');
  const [stock, setStock] = useState('6');
  const [tag, setTag] = useState('New Arrival');
  const [desc, setDesc] = useState('');
  const [fullDesc, setFullDesc] = useState('');
  const [craftsmanship, setCraftsmanship] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [sizes, setSizes] = useState<string[]>(DEFAULT_SELECTED_SIZES_BY_CAT[defaultCategory]);
  const [customSize, setCustomSize] = useState('');
  const [colors, setColors] = useState<{ name: string; hex: string }[]>([
    { name: 'Emerald Green', hex: '#046A38' },
  ]);
  const [customColorName, setCustomColorName] = useState('');
  const [customColorHex, setCustomColorHex] = useState('#C5A059');
  const [hexManuallyPicked, setHexManuallyPicked] = useState(false);
  const [isNew, setIsNew] = useState(true);
  const [featured, setFeatured] = useState(true);
  const [showroom, setShowroom] = useState(true);

  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setUploadError(null);
    setCustomSize('');
    setCustomColorName('');
    setCustomColorHex('#C5A059');
    setHexManuallyPicked(false);

    if (editingProduct) {
      setName(editingProduct.name);
      setCategory(editingProduct.category);
      setPrice(String(editingProduct.price));
      setStock(String(editingProduct.stock));
      setTag(editingProduct.tag);
      setDesc(editingProduct.desc);
      setFullDesc(editingProduct.fullDesc);
      setCraftsmanship(editingProduct.craftsmanship);
      const initialGallery =
        editingProduct.gallery && editingProduct.gallery.length > 0
          ? editingProduct.gallery
          : [editingProduct.image];
      setImages(
        initialGallery[0] === editingProduct.image
          ? initialGallery
          : [editingProduct.image, ...initialGallery.filter((g) => g !== editingProduct.image)]
      );
      setSizes(
        editingProduct.sizes.length > 0
          ? editingProduct.sizes
          : DEFAULT_SELECTED_SIZES_BY_CAT[editingProduct.category]
      );
      setColors(
        editingProduct.colors.length > 0
          ? editingProduct.colors
          : [{ name: 'Emerald Green', hex: '#046A38' }]
      );
      setIsNew(editingProduct.isNew);
      setFeatured(editingProduct.featured);
      setShowroom(editingProduct.showroom);
    } else {
      setName('');
      setCategory(defaultCategory);
      setPrice('4500');
      setStock('6');
      setTag('New Arrival');
      setDesc('');
      setFullDesc('');
      setCraftsmanship('');
      setImages([]);
      setSizes(DEFAULT_SELECTED_SIZES_BY_CAT[defaultCategory]);
      setColors([{ name: 'Emerald Green', hex: '#046A38' }]);
      setIsNew(true);
      setFeatured(true);
      setShowroom(true);
    }
  }, [open, editingProduct, defaultCategory]);

  if (!open) return null;

  const handleCategoryChange = (nextCat: Category) => {
    setCategory(nextCat);
    setSizes(DEFAULT_SELECTED_SIZES_BY_CAT[nextCat]);
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadError(null);

    const imageFiles = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      setUploadError('Please choose PNG, JPG, or WEBP image files.');
      return;
    }

    setIsUploading(true);
    try {
      const remainingSlots = Math.max(0, 6 - images.length);
      const batch = imageFiles.slice(0, remainingSlots);
      const compressed = await Promise.all(batch.map(compressImageFile));
      setImages((prev) => [...prev, ...compressed].slice(0, 6));
      if (imageFiles.length > remainingSlots) {
        setUploadError('Maximum of 6 gallery images per piece.');
      }
    } catch {
      setUploadError('Could not process one of the selected images.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const setPrimaryImage = (idx: number) => {
    setImages((prev) => {
      if (idx <= 0 || idx >= prev.length) return prev;
      const picked = prev[idx];
      return [picked, ...prev.filter((_, i) => i !== idx)];
    });
  };

  const removeImage = (idx: number) => {
    setImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const toggleSize = (sz: string) => {
    setSizes((prev) =>
      prev.includes(sz) ? prev.filter((item) => item !== sz) : [...prev, sz]
    );
  };

  const addCustomSize = () => {
    const clean = customSize.trim();
    if (!clean || sizes.includes(clean)) return;
    setSizes((prev) => [...prev, clean]);
    setCustomSize('');
  };

  const togglePresetColor = (c: { name: string; hex: string }) => {
    setColors((prev) => {
      const exists = prev.some((item) => item.name.toLowerCase() === c.name.toLowerCase());
      if (exists && prev.length > 1) {
        return prev.filter((item) => item.name.toLowerCase() !== c.name.toLowerCase());
      }
      if (exists) return prev;
      return [...prev, c];
    });
  };

  const removeColor = (colorName: string) => {
    setColors((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((item) => item.name !== colorName);
    });
  };

  const parseColorEntries = (raw: string, pickedHex: string, wasManualHex: boolean) => {
    return raw
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => ({
        name: part,
        hex: wasManualHex ? pickedHex : inferHexFromColorName(part, pickedHex),
      }));
  };

  const handleCustomColorInputChange = (val: string) => {
    setCustomColorName(val);
    if (!hexManuallyPicked && val.trim()) {
      setCustomColorHex(inferHexFromColorName(val, customColorHex));
    }
  };

  const addCustomColor = () => {
    const entries = parseColorEntries(customColorName, customColorHex, hexManuallyPicked);
    if (entries.length === 0) return;
    setColors((prev) => {
      const next = [...prev];
      for (const entry of entries) {
        const existingIdx = next.findIndex(
          (item) => item.name.toLowerCase() === entry.name.toLowerCase()
        );
        if (existingIdx >= 0) {
          next[existingIdx] = entry;
        } else {
          next.push(entry);
        }
      }
      return next;
    });
    setCustomColorName('');
    setHexManuallyPicked(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim() || `New ${category} Piece`;
    const numericPrice = Math.max(100, Number(price) || 4500);
    const numericStock = Math.max(0, Number(stock) || 0);

    const pendingColors = parseColorEntries(customColorName, customColorHex, hexManuallyPicked);
    const mergedColors = [...colors];
    for (const entry of pendingColors) {
      if (!mergedColors.some((item) => item.name.toLowerCase() === entry.name.toLowerCase())) {
        mergedColors.push(entry);
      }
    }

    onSave({
      name: cleanName,
      category,
      price: numericPrice,
      stock: numericStock,
      tag: tag.trim() || 'New Arrival',
      desc: desc.trim(),
      fullDesc: fullDesc.trim(),
      craftsmanship: craftsmanship.trim(),
      image: images[0] || '',
      gallery: images,
      sizes: sizes.length > 0 ? sizes : DEFAULT_SELECTED_SIZES_BY_CAT[category],
      colors: mergedColors.length > 0 ? mergedColors : [{ name: 'Emerald Green', hex: '#046A38' }],
      isNew,
      featured,
      showroom,
    });
  };

  const availableSizeChoices = Array.from(
    new Set([...SIZE_OPTIONS_BY_CAT[category], ...sizes])
  );

  return (
    <section
      aria-labelledby="product-form-modal-title"
      className="bg-surface text-on-surface border border-outline-variant w-full shadow-sm"
    >
      <form onSubmit={handleSubmit}>
        {/* Top Studio Bar with Quick Back & Save */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm sm:gap-gutter-md px-gutter-md sm:px-gutter-lg py-gutter-md border-b border-outline-variant bg-surface-container-low">
          <div className="flex items-start gap-gutter-sm min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="mt-0.5 inline-flex items-center gap-1 px-2.5 py-1.5 border border-outline-variant bg-surface font-label text-label-md uppercase text-on-surface hover:border-primary transition-colors shrink-0"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                arrow_back
              </span>
              <span>Back</span>
            </button>
            <div className="min-w-0">
              <span className="font-label text-label-md uppercase text-primary tracking-widest block">
                Catalogue Studio · {category}
              </span>
              <h2 id="product-form-modal-title" className="font-headline text-headline-sm text-on-surface truncate">
                {editingProduct ? `Edit Piece · ${editingProduct.name}` : `Add New ${category} Piece`}
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-initial px-4 py-2 border border-outline-variant bg-surface font-label text-label-md uppercase hover:border-primary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isUploading || saving}
              className="flex-1 sm:flex-initial px-5 py-2 bg-primary text-on-primary font-label text-label-md uppercase tracking-widest hover:bg-on-primary-container transition-colors disabled:opacity-50 inline-flex items-center justify-center"
            >
              {saving ? (
                <LoadingSpinner size="sm" tone="light" label="Saving..." />
              ) : editingProduct ? (
                'Save Changes'
              ) : (
                'Publish to Catalogue'
              )}
            </button>
          </div>
        </header>

        {/* Form Body */}
        <div className="p-gutter-sm sm:p-gutter-lg">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg sm:gap-gutter-xl">
            {/* Left Column: Image Upload & Gallery (5 cols) */}
            <div className="lg:col-span-5 flex flex-col gap-gutter-md">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-1 mb-gutter-xs">
                <span className="font-label text-label-md uppercase text-on-surface-variant">
                  Upload Photos ({images.length}/6)
                </span>
                {images.length > 0 && (
                  <span className="font-mono text-mono-sm text-primary">
                    1st = Front 3D · 2nd = Back 3D
                  </span>
                )}
              </div>

              {/* Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  void handleFilesSelected(e.dataTransfer.files);
                }}
                className={`border-2 border-dashed p-gutter-md sm:p-gutter-lg text-center transition-colors ${
                  isDragging
                    ? 'border-primary bg-primary-container/50'
                    : 'border-outline-variant bg-surface-container-low hover:border-primary'
                }`}
              >
                <input
                  ref={fileInputRef}
                  id="prod-image-upload"
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => void handleFilesSelected(e.target.files)}
                  className="hidden"
                />
                <span
                  className="material-symbols-outlined text-display-md-mobile text-primary block mx-auto mb-gutter-xs"
                  aria-hidden="true"
                >
                  cloud_upload
                </span>
                <p className="font-title text-title-md text-on-surface flex items-center justify-center gap-gutter-xs">
                  {isUploading ? (
                    <LoadingSpinner size="sm" label="Optimizing photos..." />
                  ) : (
                    'Drop product photos here'
                  )}
                </p>
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5 mb-gutter-md">
                  PNG, JPG, or WEBP · Upload up to 6 angles
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 bg-primary text-on-primary font-label text-label-md uppercase tracking-widest hover:bg-on-primary-container transition-colors"
                >
                  Choose Image Files
                </button>
              </div>

              {uploadError && (
                <p className="font-body text-body-sm text-error mt-gutter-xs">{uploadError}</p>
              )}
            </div>

            {/* Cover + Gallery Previews */}
            {images.length > 0 ? (
              <div className="flex flex-col gap-gutter-sm">
                <div className="relative aspect-[3/4] bg-surface-container-low border border-outline-variant overflow-hidden">
                  <AtelierImage
                    src={images[0]}
                    alt="Primary cover preview"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-gutter-sm left-gutter-sm px-2.5 py-1 bg-primary text-on-primary font-label text-label-md uppercase tracking-widest">
                    Primary Cover
                  </span>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-4 gap-gutter-xs">
                  {images.map((src, idx) => (
                    <div
                      key={`${idx}-${src.slice(0, 24)}`}
                      className={`relative aspect-[3/4] border overflow-hidden group ${
                        idx === 0 ? 'border-primary' : 'border-outline-variant'
                      }`}
                    >
                      <AtelierImage
                        src={src}
                        alt={`Upload ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-on-surface/80 text-surface flex items-center justify-between px-1 py-0.5">
                        {idx > 0 ? (
                          <button
                            type="button"
                            onClick={() => setPrimaryImage(idx)}
                            title="Set as primary cover"
                            className="font-mono text-mono-sm text-accent hover:underline"
                          >
                            Cover
                          </button>
                        ) : (
                          <span className="font-mono text-mono-sm text-surface">01</span>
                        )}
                        <button
                          type="button"
                          onClick={() => removeImage(idx)}
                          aria-label={`Remove image ${idx + 1}`}
                          className="text-surface hover:text-error font-mono text-mono-sm px-1"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="border border-outline-variant bg-surface-container-low p-gutter-md text-center">
                <p className="font-body text-body-sm text-on-surface-variant">
                  Upload photos from your computer or phone to showcase this piece.
                </p>
              </div>
            )}
          </div>

          {/* Right Column: Details, Pricing, Category Sizes (7 cols) */}
          <div className="lg:col-span-7 flex flex-col gap-gutter-md">
            <div>
              <label
                htmlFor="prod-name"
                className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
              >
                Piece Name *
              </label>
              <input
                id="prod-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={`e.g. ${
                  category === 'Shoes'
                    ? 'Emerald Suede Loafers'
                    : category === 'Watches'
                    ? 'Osu Automatic Chronometer'
                    : category === 'Bags'
                    ? 'Cantonments Calfskin Tote'
                    : category === 'Accessories'
                    ? 'Hand-Rolled Silk Twill Scarf'
                    : category === 'Dresses'
                    ? 'Emerald Silk Wrap Dress'
                    : 'Heavyweight Boxy Studio Set'
                }`}
                className="w-full bg-surface border border-outline-variant px-3 py-2 font-body text-body-md focus:border-primary focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div>
                <label
                  htmlFor="prod-cat"
                  className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
                >
                  Category *
                </label>
                <select
                  id="prod-cat"
                  value={category}
                  onChange={(e) => handleCategoryChange(e.target.value as Category)}
                  className="w-full bg-surface border border-outline-variant px-3 py-2 font-body text-body-md focus:border-primary focus:outline-none"
                >
                  <option value="Apparel">Apparel &amp; Unisex Wear</option>
                  <option value="Dresses">Dresses &amp; Tailoring</option>
                  <option value="Shoes">Shoes</option>
                  <option value="Watches">Watches</option>
                  <option value="Bags">Bags</option>
                  <option value="Accessories">Accessories</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="prod-tag"
                  className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
                >
                  Editorial Badge
                </label>
                <input
                  id="prod-tag"
                  type="text"
                  value={tag}
                  onChange={(e) => setTag(e.target.value)}
                  placeholder="New Arrival"
                  className="w-full bg-surface border border-outline-variant px-3 py-2 font-body text-body-md focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div>
                <label
                  htmlFor="prod-price"
                  className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
                >
                  Price (GH₵) *
                </label>
                <input
                  id="prod-price"
                  type="number"
                  min={100}
                  required
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full bg-surface border border-outline-variant px-3 py-2 font-mono text-mono-md focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="prod-stock"
                  className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
                >
                  Stock Units
                </label>
                <input
                  id="prod-stock"
                  type="number"
                  min={0}
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  className="w-full bg-surface border border-outline-variant px-3 py-2 font-mono text-mono-md focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            {/* Category-Specific Sizes */}
            <div>
              <div className="flex items-center justify-between mb-gutter-xs">
                <span className="font-label text-label-md uppercase text-on-surface-variant">
                  {SIZE_LABEL_BY_CAT[category]}
                </span>
                <span className="font-mono text-mono-sm text-primary">
                  {sizes.length} selected
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-gutter-xs mb-gutter-xs">
                {availableSizeChoices.map((sz) => {
                  const selected = sizes.includes(sz);
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => toggleSize(sz)}
                      className={`px-3 py-1 border font-mono text-mono-sm transition-colors ${
                        selected
                          ? 'border-primary bg-primary-container text-on-primary-container'
                          : 'border-outline-variant text-on-surface-variant hover:border-primary'
                      }`}
                    >
                      {sz}
                    </button>
                  );
                })}
                <div className="w-full sm:w-auto flex items-center gap-gutter-xs sm:ml-auto mt-1 sm:mt-0">
                  <input
                    type="text"
                    value={customSize}
                    onChange={(e) => setCustomSize(e.target.value)}
                    placeholder="Custom size"
                    className="flex-1 sm:flex-initial sm:w-24 bg-surface border border-outline-variant px-2 py-1 font-mono text-mono-sm focus:border-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={addCustomSize}
                    className="px-3 py-1 border border-outline-variant font-label text-label-md uppercase hover:border-primary"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* Colors */}
            <div className="border border-outline-variant bg-surface-container-low p-gutter-sm sm:p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="prod-color-input"
                  className="font-label text-label-md uppercase text-on-surface-variant"
                >
                  Product Colour(s)
                </label>
                <span className="font-mono text-mono-sm text-primary">
                  {colors.length} selected
                </span>
              </div>

              {/* Active Selected Colour Chips */}
              <div className="flex flex-wrap items-center gap-gutter-xs">
                {colors.map((c) => (
                  <span
                    key={c.name}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-surface border border-primary text-on-surface font-body text-body-sm"
                  >
                    <span
                      className="w-3 h-3 rounded-full border border-outline-variant inline-block shrink-0"
                      style={{ backgroundColor: c.hex }}
                      aria-hidden="true"
                    />
                    <span>{c.name}</span>
                    {colors.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeColor(c.name)}
                        aria-label={`Remove ${c.name}`}
                        className="text-on-surface-variant hover:text-error font-mono text-mono-sm pl-0.5 leading-none"
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
              </div>

              {/* Direct Colour Input + Picker */}
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-gutter-xs">
                <input
                  type="color"
                  value={customColorHex}
                  onChange={(e) => {
                    setCustomColorHex(e.target.value);
                    setHexManuallyPicked(true);
                  }}
                  aria-label="Pick swatch colour"
                  className="w-9 h-9 border border-outline-variant bg-surface cursor-pointer shrink-0"
                />
                <input
                  id="prod-color-input"
                  type="text"
                  value={customColorName}
                  onChange={(e) => handleCustomColorInputChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomColor();
                    }
                  }}
                  placeholder="Type a colour (e.g. Burgundy, Black)"
                  className="flex-1 min-w-[140px] bg-surface border border-outline-variant px-3 py-1.5 font-body text-body-sm focus:border-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addCustomColor}
                  className="w-full sm:w-auto px-3 py-1.5 bg-surface border border-primary text-primary hover:bg-primary hover:text-on-primary font-label text-label-md uppercase transition-colors shrink-0"
                >
                  Add Colour
                </button>
              </div>

              {/* Quick Preset Swatches */}
              <div className="flex flex-wrap items-center gap-gutter-xs pt-gutter-xs border-t border-outline-variant/60">
                <span className="font-label text-label-md uppercase text-on-surface-variant mr-1">
                  Quick Picks:
                </span>
                {PRESET_COLORS.map((c) => {
                  const active = colors.some(
                    (item) => item.name.toLowerCase() === c.name.toLowerCase()
                  );
                  return (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => togglePresetColor(c)}
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 border font-body text-body-sm transition-colors ${
                        active
                          ? 'border-primary bg-primary-container text-on-primary-container'
                          : 'border-outline-variant bg-surface text-on-surface-variant hover:border-primary'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-outline-variant inline-block"
                        style={{ backgroundColor: c.hex }}
                        aria-hidden="true"
                      />
                      <span>{c.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Descriptions */}
            <div>
              <label
                htmlFor="prod-desc"
                className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
              >
                Short Catalogue Summary
              </label>
              <input
                id="prod-desc"
                type="text"
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder="One-line highlight shown on shop cards..."
                className="w-full bg-surface border border-outline-variant px-3 py-2 font-body text-body-md focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="prod-full-desc"
                className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
              >
                Editorial Story &amp; Silhouette Notes
              </label>
              <textarea
                id="prod-full-desc"
                rows={2}
                value={fullDesc}
                onChange={(e) => setFullDesc(e.target.value)}
                placeholder="Detailed silhouette, fit, and occasion styling notes..."
                className="w-full bg-surface border border-outline-variant px-3 py-2 font-body text-body-md focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="prod-craft"
                className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
              >
                Craftsmanship &amp; Materials
              </label>
              <input
                id="prod-craft"
                type="text"
                value={craftsmanship}
                onChange={(e) => setCraftsmanship(e.target.value)}
                placeholder="e.g. 100% Italian kid suede, brushed-gold clasp..."
                className="w-full bg-surface border border-outline-variant px-3 py-2 font-body text-body-md focus:border-primary focus:outline-none"
              />
            </div>

            {/* Flags */}
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-gutter-sm sm:gap-gutter-lg pt-gutter-xs border-t border-outline-variant">
              <label className="flex items-center gap-gutter-xs cursor-pointer font-body text-body-md">
                <input
                  type="checkbox"
                  checked={isNew}
                  onChange={(e) => setIsNew(e.target.checked)}
                  className="text-primary focus:ring-primary accent-primary"
                />
                <span>New Arrival</span>
              </label>
              <label className="flex items-center gap-gutter-xs cursor-pointer font-body text-body-md">
                <input
                  type="checkbox"
                  checked={featured}
                  onChange={(e) => setFeatured(e.target.checked)}
                  className="text-primary focus:ring-primary accent-primary"
                />
                <span>Featured in Shop</span>
              </label>
              <label className="flex items-center gap-gutter-xs cursor-pointer font-body text-body-md">
                <input
                  type="checkbox"
                  checked={showroom}
                  onChange={(e) => setShowroom(e.target.checked)}
                  className="text-primary focus:ring-primary accent-primary"
                />
                <span>Feature in 3D Showroom</span>
              </label>
            </div>
          </div>
          </div>
        </div>

        {/* Footer Actions */}
        <footer className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm px-gutter-md sm:px-gutter-lg py-gutter-md border-t border-outline-variant bg-surface-container-low">
          <span className="font-body text-body-sm text-on-surface-variant">
            Changes sync immediately to Shop, Product Details, and 3D Salon.
          </span>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-sm sm:ml-auto w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 border border-outline-variant bg-surface font-label text-label-md uppercase hover:border-primary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isUploading || saving}
              className="px-6 py-2.5 bg-primary text-on-primary font-label text-label-md uppercase tracking-widest hover:bg-on-primary-container transition-colors disabled:opacity-50 inline-flex items-center justify-center"
            >
              {saving ? (
                <LoadingSpinner size="sm" tone="light" label="Saving..." />
              ) : editingProduct ? (
                'Save Changes'
              ) : (
                'Publish to Catalogue'
              )}
            </button>
          </div>
        </footer>
      </form>
    </section>
  );
};
