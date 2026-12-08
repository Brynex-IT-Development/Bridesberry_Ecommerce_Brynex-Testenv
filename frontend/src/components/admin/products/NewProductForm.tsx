"use client";

import React, { useState, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  X,
  Loader2,
  Sparkles,
  Check,
  ChevronDown,
  Plus,
  Trash2,
  Image as ImageIcon,
  RefreshCw,
} from "lucide-react";
import { AdminCategory, AdminProductFormData, AdminProductMedia, AdminProductVariant, CUSTOM_MATERIAL_VALUE } from "@/types/admin";
import { createProduct, updateProduct } from "@/services/products.service";
import { getAdminCategories, createCategory } from "@/services/categories.service";
import { uploadFile } from "@/services/media.service";
import { lookupRootfinProductBySku, RootfinProductLookupResult } from "@/services/rootfin.service";
import { resolveParentCategory, slugify } from "@/lib/utils";
import AdminToast from "@/components/admin/shared/AdminToast";
import ProductImageSlotGrid, { ProductImageSlot } from "@/components/admin/products/ProductImageSlotGrid";
import ProductLivePreview from "@/components/admin/products/ProductLivePreview";

const QuickCreateCategoryModal = dynamic(
  () => import("@/components/admin/products/QuickCreateCategoryModal"),
  { ssr: false },
);

interface VariantRow {
  optionName: string;
  values: string; // Comma separated
}

export type VariantImageSlot = ProductImageSlot;

export const createDefaultVariantSlots = (): VariantImageSlot[] => [
  { role: "PRIMARY", label: "Upload Primary Image", sublabel: "JPG, PNG (Max 10 MB)" },
  { role: "HOVER", label: "Hover", sublabel: "(Optional)" },
  { role: "GALLERY_1", label: "Gallery", sublabel: "(Optional)" },
  { role: "GALLERY_2", label: "Gallery", sublabel: "(Optional)" },
];

type ImageSlot = ProductImageSlot;

interface NewProductFormProps {
  initialData?: AdminProductFormData;
  mode?: "create" | "edit";
}

export default function NewProductForm({ initialData, mode = "create" }: NewProductFormProps = {}) {
  const router = useRouter();

  // Basic Form State
  const [productName, setProductName] = useState(initialData?.name || "");
  const [sku, setSku] = useState(initialData?.sku || "");
  const [mainCategory, setMainCategory] = useState(initialData?.mainCategory || "Jewellery");
  const [categoryId, setCategoryId] = useState(initialData?.category || "");
  const [sellingPrice, setSellingPrice] = useState(initialData?.sellingPrice || "");
  const [mrp, setMrp] = useState(initialData?.mrp || "");
  const [stockQuantity, setStockQuantity] = useState(
    initialData?.initialStock !== undefined ? String(initialData.initialStock) : ""
  );
  const [shortDescription, setShortDescription] = useState(
    initialData?.shortDescription || initialData?.description || ""
  );
  const imagesSectionRef = useRef<HTMLDivElement | null>(null);

  // Initialize image slots from initialData if available
  const getInitialSlots = (): ImageSlot[] => {
    const slots: ImageSlot[] = [
      { role: "PRIMARY", label: "Upload Primary Image", sublabel: "JPG, PNG (Max 10 MB)" },
      { role: "HOVER", label: "Hover", sublabel: "(Optional)" },
      { role: "GALLERY_1", label: "Gallery", sublabel: "(Optional)" },
      { role: "GALLERY_2", label: "Gallery", sublabel: "(Optional)" },
    ];

    if (initialData?.media && initialData.media.length > 0) {
      // Exclude color-variant images (altText starting with "Color:") so they never leak into base gallery slots
      const baseMedia = initialData.media.filter(
        (m: AdminProductMedia) => !(m.altText && m.altText.toLowerCase().trim().startsWith("color:"))
      );
      const primary = baseMedia.find((m: AdminProductMedia) => m.isPrimary || m.imageRole === "PRIMARY");
      const hover = baseMedia.find((m: AdminProductMedia) => m.imageRole === "HOVER");
      const galleries = baseMedia.filter(
        (m: AdminProductMedia) => m !== primary && m !== hover && (m.imageRole === "GALLERY" || !m.imageRole)
      );

      if (primary?.url) slots[0].url = primary.url;
      if (hover?.url) slots[1].url = hover.url;
      if (galleries[0]?.url) slots[2].url = galleries[0].url;
      if (galleries[1]?.url) slots[3].url = galleries[1].url;
    }

    return slots;
  };

  const [imageSlots, setImageSlots] = useState<ImageSlot[]>(getInitialSlots);

  // Variant Rows
  const getInitialVariants = (): VariantRow[] => {
    if (initialData?.variants && initialData.variants.length > 0) {
      const grouped: Record<string, string[]> = {};
      initialData.variants.forEach((v: AdminProductVariant) => {
        const match = v.name?.match(/^([^:]+):\s*(.+)$/);
        if (match) {
          const opt = match[1].trim();
          const val = match[2].trim();
          if (!grouped[opt]) grouped[opt] = [];
          if (!grouped[opt].includes(val)) grouped[opt].push(val);
        } else {
          if (!grouped["Color"]) grouped["Color"] = [];
          if (!grouped["Color"].includes(v.name.trim())) grouped["Color"].push(v.name.trim());
        }
      });
      const rows = Object.entries(grouped).map(([optionName, vals]) => ({
        optionName,
        values: vals.join(", "),
      }));
      return rows.length > 0 ? rows : [{ optionName: "Color", values: "" }];
    }
    return [{ optionName: "Color", values: "" }];
  };

  const [variantRows, setVariantRows] = useState<VariantRow[]>(getInitialVariants);

  // Initial Variant Images: from initialData media matching "Color: {name}"
  const getInitialVariantImages = (): Record<string, VariantImageSlot[]> => {
    const map: Record<string, VariantImageSlot[]> = {};
    if (initialData?.media && initialData.media.length > 0) {
      initialData.media.forEach((m: AdminProductMedia) => {
        if (m.altText && m.altText.toLowerCase().startsWith("color:")) {
          const raw = m.altText.replace(/^color:\s*/i, "").trim();
          const parts = raw.split("|").map((p) => p.trim());
          const colorName = parts[0];
          const roleStr = (parts[1] || "").toUpperCase();
          const colorKey = colorName.toLowerCase();

          if (!map[colorKey]) {
            map[colorKey] = createDefaultVariantSlots();
          }

          if (roleStr === "HOVER") {
            map[colorKey][1].url = m.url;
          } else if (roleStr === "GALLERY_1") {
            map[colorKey][2].url = m.url;
          } else if (roleStr === "GALLERY_2") {
            map[colorKey][3].url = m.url;
          } else if (roleStr === "PRIMARY" || !roleStr) {
            if (!map[colorKey][0].url) {
              map[colorKey][0].url = m.url;
            } else if (!map[colorKey][2].url) {
              map[colorKey][2].url = m.url;
            } else if (!map[colorKey][3].url) {
              map[colorKey][3].url = m.url;
            }
          }
        }
      });
    }
    return map;
  };

  const [variantImages, setVariantImages] = useState<Record<string, VariantImageSlot[]>>(getInitialVariantImages);
  const variantFileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [activePreviewColor, setActivePreviewColor] = useState<string | null>(null);
  const [selectedColorTab, setSelectedColorTab] = useState<string>("ALL");

  // Quick Category Creation
  const [showQuickCategoryModal, setShowQuickCategoryModal] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [isCreatingCat, setIsCreatingCat] = useState(false);
  const [catModalError, setCatModalError] = useState<string | null>(null);

  // Publishing Toggles
  const [showOnHomepage, setShowOnHomepage] = useState(initialData?.showOnHomepage ?? false);
  const [featuredProduct, setFeaturedProduct] = useState(initialData?.isFeatured ?? false);
  const [newArrival, setNewArrival] = useState(initialData?.isNewArrival ?? true);

  // Categories list
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);

  // Submission State & Feedback
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Rootfin ERP SKU Lookup State
  const [isFetchingRootfin, setIsFetchingRootfin] = useState(false);
  const [rootfinFeedback, setRootfinFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [rootfinProductData, setRootfinProductData] = useState<RootfinProductLookupResult | null>(null);

  // Hidden file inputs
  const fileInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    getAdminCategories()
      .then((data) => {
        const activeCats = data.filter((c) => c.status === "Active");
        setCategories(activeCats);
        setCategoriesLoading(false);

        // If editing, deduce initial main category from existing categoryId/category slug
        if (initialData?.category) {
          const matched = activeCats.find(
            (c) => c.id === initialData.category || c.slug === initialData.category
          );
          if (matched) {
            setCategoryId(matched.id);
            const parent =
              matched.parentCategory ||
              (matched.name.toLowerCase().includes("clutch") || matched.slug.includes("clutch")
                ? "Bridal Clutches"
                : matched.name.toLowerCase().includes("footwear") || matched.slug.includes("footwear") || matched.slug.includes("heel")
                  ? "Bridal Footwear"
                  : "Jewellery");
            setMainCategory(parent);
          }
        }
      })
      .catch((err) => {
        console.error("Failed to load categories:", err);
        setCategoriesLoading(false);
      });
  }, [initialData?.category]);

  // Compute Discount
  const mrpNum = parseFloat(mrp) || 0;
  const sellNum = parseFloat(sellingPrice) || 0;
  const discountPercent =
    mrpNum > sellNum && sellNum > 0
      ? Math.round(((mrpNum - sellNum) / mrpNum) * 100)
      : 0;

  // Filter subcategories matching the selected Main Category
  const filteredSubCategories = categories.filter((c) => {
    return resolveParentCategory(c) === mainCategory;
  });

  // Fetch product details from Rootfin ERP by SKU / Barcode
  const handleFetchFromRootfin = async (overrideSku?: string) => {
    const querySku = (overrideSku ?? sku).trim();
    if (!querySku) {
      setRootfinFeedback({ type: "error", message: "Enter or scan a SKU first." });
      return;
    }

    setIsFetchingRootfin(true);
    setRootfinFeedback(null);

    try {
      const data = await lookupRootfinProductBySku(querySku);
      setRootfinProductData(data);

      if (data.sku) setSku(data.sku);
      if (data.name) setProductName(data.name);
      if (data.sellingPrice > 0) setSellingPrice(String(data.sellingPrice));
      if (data.mrp > 0) setMrp(String(data.mrp));
      setStockQuantity(String(data.stock ?? 0));
      if (data.shortDescription) setShortDescription(data.shortDescription);

      if (data.category && categories.length > 0) {
        const lowerCat = data.category.toLowerCase();
        const matchedCat = categories.find(
          (c) =>
            c.name.toLowerCase() === lowerCat ||
            c.slug.toLowerCase() === lowerCat ||
            c.name.toLowerCase().includes(lowerCat),
        );
        if (matchedCat) {
          setMainCategory(resolveParentCategory(matchedCat));
          setCategoryId(matchedCat.id);
        }
      }

      if (data.isGroup && Array.isArray(data.variants) && data.variants.length > 0) {
        const uniqueColors = Array.from(
          new Set(
            data.variants
              .map((v) => v.color?.trim())
              .filter((v): v is string => Boolean(v)),
          ),
        );
        const uniqueSizes = Array.from(
          new Set(
            data.variants
              .map((v) => v.size?.trim())
              .filter((v): v is string => Boolean(v)),
          ),
        );

        const nextRows: VariantRow[] = [];
        if (uniqueColors.length > 0) {
          nextRows.push({ optionName: "Color", values: uniqueColors.join(", ") });
        }
        if (uniqueSizes.length > 0) {
          nextRows.push({ optionName: "Size", values: uniqueSizes.join(", ") });
        }
        if (nextRows.length === 0) {
          const fallbackNames = Array.from(
            new Set(
              data.variants
                .map((v) => (v.name || v.sku || "").trim())
                .filter(Boolean),
            ),
          );
          if (fallbackNames.length > 0) {
            nextRows.push({ optionName: "Color", values: fallbackNames.join(", ") });
          }
        }
        if (nextRows.length > 0) {
          setVariantRows(nextRows);
        }

        setRootfinFeedback({
          type: "success",
          message: `Auto-filled group from Rootfin (${data.variants.length} variants, ${data.stock} total stock).`,
        });
      } else {
        setRootfinFeedback({
          type: "success",
          message: `Auto-filled from Rootfin (${data.stock} in stock).`,
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "SKU not found in Rootfin ERP.";
      setRootfinFeedback({ type: "error", message: msg });
    } finally {
      setIsFetchingRootfin(false);
    }
  };

  // Quick Create Category from within product form
  const handleQuickCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) {
      setCatModalError("Please enter a category name.");
      return;
    }
    setIsCreatingCat(true);
    setCatModalError(null);
    try {
      const cleanSlug = slugify(newCategoryName);
      const created = await createCategory({
        name: newCategoryName.trim(),
        slug: cleanSlug,
        parentCategory: mainCategory,
        description: `[Parent: ${mainCategory}]`,
        status: "Active",
        displayOrder: 1,
      });

      // Reload categories list
      const freshCats = await getAdminCategories();
      const activeCats = freshCats.filter((c) => c.status === "Active");
      setCategories(activeCats);
      setCategoryId(created.id);
      setShowQuickCategoryModal(false);
      setNewCategoryName("");
      setToastMessage(`Category "${created.name}" created and selected!`);
    } catch (err) {
      setCatModalError(err instanceof Error ? err.message : "Failed to create category");
    } finally {
      setIsCreatingCat(false);
    }
  };

  // Handle File Selection
  const handleFileChange = (index: number, file: File | null) => {
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);
    setImageSlots((prev) => {
      const copy = [...prev];
      copy[index] = {
        ...copy[index],
        file,
        previewUrl,
        url: undefined,
      };
      return copy;
    });
  };

  const handleRemoveImage = (index: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setImageSlots((prev) => {
      const copy = [...prev];
      if (copy[index].previewUrl) {
        URL.revokeObjectURL(copy[index].previewUrl!);
      }
      copy[index] = {
        ...copy[index],
        file: undefined,
        previewUrl: undefined,
        url: undefined,
      };
      return copy;
    });
    if (fileInputRefs.current[index]) {
      fileInputRefs.current[index]!.value = "";
    }
  };

  // Add / Remove Variant Row
  const handleAddVariantRow = () => {
    setVariantRows((prev) => [...prev, { optionName: "Color", values: "" }]);
  };

  const handleRemoveVariantRow = (index: number) => {
    setVariantRows((prev) => prev.filter((_, i) => i !== index));
  };

  const handleVariantChange = (index: number, field: "optionName" | "values", val: string) => {
    setVariantRows((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: val };
      return copy;
    });
  };

  // Variant Image Slot Selection & Removal
  const handleVariantSlotChange = (color: string, slotIndex: number, file: File | null) => {
    if (!file) return;
    const key = color.toLowerCase().trim();
    const previewUrl = URL.createObjectURL(file);
    setVariantImages((prev) => {
      const currentSlots = prev[key] ? [...prev[key]] : createDefaultVariantSlots();
      currentSlots[slotIndex] = {
        ...currentSlots[slotIndex],
        file,
        previewUrl,
        url: undefined,
      };
      return {
        ...prev,
        [key]: currentSlots,
      };
    });
  };

  const handleRemoveVariantSlot = (color: string, slotIndex: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const key = color.toLowerCase().trim();
    setVariantImages((prev) => {
      if (!prev[key]) return prev;
      const currentSlots = [...prev[key]];
      if (currentSlots[slotIndex]?.previewUrl && currentSlots[slotIndex].previewUrl?.startsWith("blob:")) {
        try {
          URL.revokeObjectURL(currentSlots[slotIndex].previewUrl!);
        } catch { }
      }
      const defaultSlots = createDefaultVariantSlots();
      currentSlots[slotIndex] = {
        ...defaultSlots[slotIndex],
        url: undefined,
        file: undefined,
        previewUrl: undefined,
      };
      return {
        ...prev,
        [key]: currentSlots,
      };
    });
    const inputKey = `${key}-${slotIndex}`;
    if (variantFileInputRefs.current[inputKey]) {
      variantFileInputRefs.current[inputKey]!.value = "";
    }
  };

  // Generate clean slug from name
  const generateSlug = (name: string) => {
    const base = slugify(name);
    const rand = Math.random().toString(36).substring(2, 6);
    return `${base || "product"}-${rand}`;
  };

  // Generate clean SKU
  const generateSku = (name: string) => {
    const prefix = (name.replace(/[^A-Za-z]/g, "").substring(0, 3) || "BB").toUpperCase();
    const rand = Math.floor(1000 + Math.random() * 9000);
    return `${prefix}-${rand}`;
  };

  // Save / Publish
  const handleSave = async (status: "Draft" | "Active") => {
    setErrorMessage(null);

    // Validation
    if (!productName.trim()) {
      setErrorMessage("Please enter a Product Name.");
      return;
    }
    if (!categoryId) {
      setErrorMessage("Please select a Category.");
      return;
    }
    if (!sellingPrice || sellNum <= 0) {
      setErrorMessage("Please enter a valid Selling Price.");
      return;
    }
    if (!mrp || mrpNum <= 0) {
      setErrorMessage("Please enter a valid MRP.");
      return;
    }
    if (sellNum > mrpNum) {
      setErrorMessage("Selling price cannot be greater than MRP.");
      return;
    }

    const hasPrimary = imageSlots[0].file || imageSlots[0].url;
    if (!hasPrimary) {
      setErrorMessage("Please upload at least a Primary Image.");
      return;
    }

    setIsSubmitting(true);

    try {
      // 1. Upload base media files (Primary, Hover, Gallery 1 & 2)
      const uploadedImages: {
        url: string;
        isPrimary: boolean;
        imageRole: "PRIMARY" | "HOVER" | "GALLERY";
        sortOrder: number;
        altText?: string;
      }[] = [];

      for (let i = 0; i < imageSlots.length; i++) {
        const slot = imageSlots[i];
        let finalUrl = slot.url;

        if (slot.file) {
          finalUrl = await uploadFile(slot.file, "products/images");
        }

        if (finalUrl) {
          const role: "PRIMARY" | "HOVER" | "GALLERY" =
            slot.role === "PRIMARY"
              ? "PRIMARY"
              : slot.role === "HOVER"
                ? "HOVER"
                : "GALLERY";

          uploadedImages.push({
            url: finalUrl,
            isPrimary: slot.role === "PRIMARY",
            imageRole: role,
            sortOrder: i + 1,
            altText: slot.role === "PRIMARY" ? productName : undefined,
          });
        }
      }

      // 1.5 Upload Color Variant Images (4 slots per variant)
      let colorSortOrder = 10;
      for (const row of variantRows) {
        if (row.optionName.toLowerCase() === "color" || row.optionName.toLowerCase() === "colour") {
          const colors = row.values
            .split(",")
            .map((c) => c.trim())
            .filter(Boolean);

          for (const color of colors) {
            const key = color.toLowerCase();
            const slots = variantImages[key];
            if (slots && slots.length > 0) {
              for (let sIdx = 0; sIdx < slots.length; sIdx++) {
                const slot = slots[sIdx];
                let finalUrl = slot.url;

                if (slot.file) {
                  finalUrl = await uploadFile(slot.file, "products/images");
                }

                if (finalUrl) {
                  uploadedImages.push({
                    url: finalUrl,
                    isPrimary: false,
                    imageRole: "GALLERY",
                    sortOrder: colorSortOrder++,
                    altText: `Color: ${color} | ${slot.role}`,
                  });
                }
              }
            }
          }
        }
      }

      // 2. Prepare Variants payload
      const variantsPayload: {
        id?: string;
        name: string;
        sku: string;
        sellingPrice?: number;
        isActive: boolean;
        initialStock?: number;
        rootfinItemId?: string;
      }[] = [];

      const baseSku = generateSku(productName);
      const parsedStock = parseInt(stockQuantity, 10);
      const stock = Number.isNaN(parsedStock)
        ? (mode === "edit" ? (initialData?.initialStock ?? 0) : 10)
        : Math.max(0, parsedStock);

      const rootfinGroupVariants =
        rootfinProductData?.isGroup && Array.isArray(rootfinProductData.variants)
          ? rootfinProductData.variants
          : [];
      const hasCombinedRootfinVariants = rootfinGroupVariants.some(
        (rv) => Boolean(rv.color?.trim()) && Boolean(rv.size?.trim()),
      );

      if (hasCombinedRootfinVariants) {
        const activeColors = new Set(
          variantRows
            .filter((r) => r.optionName.toLowerCase() === "color" || r.optionName.toLowerCase() === "colour")
            .flatMap((r) => r.values.split(",").map((v) => v.trim().toLowerCase()).filter(Boolean)),
        );
        const activeSizes = new Set(
          variantRows
            .filter((r) => r.optionName.toLowerCase().includes("size"))
            .flatMap((r) => r.values.split(",").map((v) => v.trim().toLowerCase()).filter(Boolean)),
        );

        rootfinGroupVariants.forEach((rv, idx) => {
          const c = rv.color?.trim();
          const s = rv.size?.trim();
          if (activeColors.size > 0 && c && !activeColors.has(c.toLowerCase())) return;
          if (activeSizes.size > 0 && s && !activeSizes.has(s.toLowerCase())) return;

          const variantName =
            c && s
              ? `Color: ${c} / Size: ${s}`
              : c
                ? `Color: ${c}`
                : s
                  ? `Size: ${s}`
                  : rv.name || `Variant ${idx + 1}`;
          const existingVariant = initialData?.variants?.find(
            (v: AdminProductVariant) =>
              (rv.sku && v.sku.toLowerCase() === rv.sku.toLowerCase()) ||
              v.name.toLowerCase() === variantName.toLowerCase(),
          );

          variantsPayload.push({
            id: existingVariant?.id,
            name: variantName,
            sku: rv.sku || existingVariant?.sku || `${baseSku}-V-${idx + 1}`,
            sellingPrice: rv.sellingPrice > 0 ? rv.sellingPrice : sellNum,
            isActive: rv.isActive,
            initialStock: rv.stock,
            ...(rv.rootfinItemId ? { rootfinItemId: rv.rootfinItemId } : {}),
          });
        });
      } else {
        variantRows.forEach((row) => {
          const splitVals = row.values
            .split(",")
            .map((v) => v.trim())
            .filter(Boolean);
          const optLower = row.optionName.toLowerCase();

          splitVals.forEach((val, vIdx) => {
            const variantName = `${row.optionName}: ${val}`;
            const valLower = val.toLowerCase();
            const matchedRootfin = rootfinGroupVariants.find((rv) => {
              if (optLower === "color" || optLower === "colour") {
                return (
                  rv.color?.trim().toLowerCase() === valLower ||
                  rv.name?.trim().toLowerCase() === valLower
                );
              }
              if (optLower.includes("size")) {
                return (
                  rv.size?.trim().toLowerCase() === valLower ||
                  rv.name?.trim().toLowerCase() === valLower
                );
              }
              return rv.name?.trim().toLowerCase() === valLower;
            });

            const existingVariant = initialData?.variants?.find(
              (v: AdminProductVariant) =>
                (matchedRootfin?.sku && v.sku.toLowerCase() === matchedRootfin.sku.toLowerCase()) ||
                v.name.toLowerCase() === variantName.toLowerCase(),
            );

            const computedVariantStock =
              matchedRootfin !== undefined
                ? matchedRootfin.stock
                : existingVariant && mode === "edit"
                  ? existingVariant.stock
                  : stock === 0
                    ? 0
                    : Math.max(1, Math.floor(stock / (splitVals.length || 1)));

            variantsPayload.push({
              id: existingVariant?.id,
              name: variantName,
              sku:
                matchedRootfin?.sku ||
                existingVariant?.sku ||
                `${baseSku}-${row.optionName.substring(0, 2).toUpperCase()}-${vIdx + 1}`,
              sellingPrice:
                matchedRootfin && matchedRootfin.sellingPrice > 0
                  ? matchedRootfin.sellingPrice
                  : sellNum,
              isActive: matchedRootfin ? matchedRootfin.isActive : true,
              initialStock: computedVariantStock,
              ...(matchedRootfin?.rootfinItemId
                ? { rootfinItemId: matchedRootfin.rootfinItemId }
                : {}),
            });
          });
        });
      }

      // 3. Assemble complete payload (preserving existing edit-mode metadata fields)
      const slug = initialData?.slug || generateSlug(productName);
      const effectiveCategoryId = categoryId;
      const trimmedShortDesc = shortDescription.trim();
      const preservedDescription =
        mode === "edit" &&
        initialData?.description &&
        initialData.description !== initialData.shortDescription
          ? initialData.description
          : trimmedShortDesc || undefined;

      const resolvedMaterial =
        rootfinProductData?.material ||
        (initialData?.material === CUSTOM_MATERIAL_VALUE
          ? initialData.customMaterial || undefined
          : initialData?.material || undefined);
      const parsedCostPrice =
        rootfinProductData?.costPrice != null
          ? rootfinProductData.costPrice
          : initialData?.costPrice !== undefined && initialData.costPrice !== ""
            ? parseFloat(initialData.costPrice)
            : undefined;
      const resolvedPackageLength =
        rootfinProductData?.packageLength ?? initialData?.packageLength;
      const resolvedPackageWidth =
        rootfinProductData?.packageWidth ?? initialData?.packageWidth;
      const resolvedPackageHeight =
        rootfinProductData?.packageHeight ?? initialData?.packageHeight;
      const resolvedPackageWeight =
        rootfinProductData?.packageWeight ?? initialData?.packageWeight;

      const payload = {
        name: productName.trim(),
        sku: sku.trim() || initialData?.sku || baseSku,
        slug,
        shortDescription: trimmedShortDesc || undefined,
        description: preservedDescription,
        sellingPrice: sellNum,
        mrp: mrpNum,
        ...(parsedCostPrice !== undefined && !Number.isNaN(parsedCostPrice)
          ? { costPrice: parsedCostPrice }
          : {}),
        categoryId: effectiveCategoryId,
        status: status === "Active" ? "ACTIVE" : "DRAFT",
        featured: featuredProduct,
        newArrival: newArrival,
        bestSeller: initialData?.isBestSeller ?? false,
        showOnHomepage,
        occasion: initialData?.occasion || "Everyday",
        gender: initialData?.gender || "Unisex",
        ...(resolvedMaterial ? { material: resolvedMaterial } : {}),
        ...(initialData?.collection ? { collection: initialData.collection } : {}),
        ...(rootfinProductData?.rootfinItemId ? { rootfinItemId: rootfinProductData.rootfinItemId } : {}),
        ...(resolvedPackageLength != null ? { packageLength: resolvedPackageLength } : {}),
        ...(resolvedPackageWidth != null ? { packageWidth: resolvedPackageWidth } : {}),
        ...(resolvedPackageHeight != null ? { packageHeight: resolvedPackageHeight } : {}),
        ...(resolvedPackageWeight != null ? { packageWeight: resolvedPackageWeight } : {}),
        trackInventory: initialData?.trackInventory ?? true,
        initialStock: stock,
        minStock: initialData?.minStock !== undefined ? initialData.minStock : 2,
        images: uploadedImages,
        variants: variantsPayload,
      };

      if (mode === "edit" && initialData?.id) {
        await updateProduct(initialData.id, payload);
        setToastMessage(`Product "${productName}" updated successfully!`);
      } else {
        await createProduct(payload);
        setToastMessage(`Product successfully ${status === "Active" ? "published" : "saved as draft"}!`);
      }

      setTimeout(() => {
        router.push("/admin/products");
      }, 1200);
    } catch (err: unknown) {
      console.error(err);
      const msg = err instanceof Error ? err.message : "Failed to create product.";
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Preview active image (switches to activePreviewColor if chosen)
  const activeVariantSlots = activePreviewColor ? variantImages[activePreviewColor.toLowerCase()] : null;
  const previewSlots =
    activeVariantSlots && activeVariantSlots.some((s) => s.previewUrl || s.url)
      ? activeVariantSlots
      : imageSlots;

  const primaryDisplayImage =
    previewSlots[0]?.previewUrl ||
    previewSlots[0]?.url ||
    imageSlots[0]?.previewUrl ||
    imageSlots[0]?.url ||
    "/placeholder.png";

  // Collect all unique color variant names across all Color rows
  const allColorVariants = Array.from(
    new Set(
      variantRows
        .filter((r) => r.optionName.toLowerCase() === "color" || r.optionName.toLowerCase() === "colour")
        .flatMap((r) => r.values.split(",").map((c) => c.trim()).filter(Boolean))
    )
  );

  return (
    <div className="w-full pb-20">
      {/* Toast Notification */}
      <AdminToast
        message={toastMessage}
        className="fixed top-6 right-6 z-50 bg-[#1C1B19] text-white border border-[#C99213] rounded-lg shadow-2xl px-6 py-3.5 text-xs font-semibold flex items-center space-x-2.5 animate-bounce"
        icon={<Check className="w-4 h-4 text-[#C99213]" />}
      />

      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1
            style={{ fontFamily: "'Raleway', sans-serif" }}
            className="text-2xl sm:text-3xl font-bold text-neutral-900 tracking-tight"
          >
            {mode === "edit" ? "Edit Product" : "Add Product"}
          </h1>
          <p className="text-xs text-neutral-450 mt-1 font-questrial">
            {mode === "edit"
              ? `Modify details, pricing, media, and variants for ${productName || "product"}`
              : "Quickly add products to Brides Berry"}
          </p>
        </div>

        {/* Action Buttons: Save as Draft | Publish Product */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => handleSave("Draft")}
            className="px-6 py-2.5 bg-white hover:bg-neutral-50 text-neutral-800 border border-neutral-300 rounded-lg text-xs font-medium font-questrial transition-colors disabled:opacity-50 cursor-pointer shadow-2xs"
          >
            Save as Draft
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => handleSave("Active")}
            className="px-6 py-2.5 bg-[#C99213] hover:bg-[#b07e0c] text-white rounded-lg text-xs font-medium font-questrial transition-all flex items-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>{mode === "edit" ? "Save Changes" : "Publish Product"}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {errorMessage && (
        <div className="mb-6 p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-medium flex items-center justify-between">
          <span>{errorMessage}</span>
          <button onClick={() => setErrorMessage(null)} className="text-rose-500 hover:text-rose-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Grid: Left Form (7 cols) + Right Live Preview (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* ============================================================== */}
        {/* LEFT COLUMN: FORM CARDS                                       */}
        {/* ============================================================== */}
        <div className="lg:col-span-7 space-y-6">
          {/* 1. BASIC DETAILS CARD */}
          <div className="bg-white border border-neutral-200 rounded-2xl p-6 sm:p-7 shadow-2xs space-y-5">
            <div className="flex items-baseline justify-between border-b border-neutral-100 pb-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-900 font-sans">
                Basic Details
              </h2>
              <span className="text-[10px] text-neutral-400 font-questrial">
                Auto-filled from barcode scanner or ERP
              </span>
            </div>

            {/* Row 1: Product Name & SKU */}
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-8">
                  <label className="text-[11px] font-medium text-neutral-700 block mb-1.5 font-questrial">
                    Product Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Men's Derby Shoe - Black Size 8"
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-neutral-250 rounded-lg text-xs text-neutral-800 placeholder-neutral-400 focus:outline-none focus:border-[#C99213] focus:ring-1 focus:ring-[#C99213] transition-all bg-white"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="text-[11px] font-medium text-neutral-700 block mb-1.5 font-questrial">
                    SKU (Code / Barcode) <span className="text-red-500">*</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      placeholder="e.g. BB-NCK-001"
                      value={sku}
                      onChange={(e) => {
                        setSku(e.target.value);
                        if (rootfinFeedback) setRootfinFeedback(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleFetchFromRootfin();
                        }
                      }}
                      className="w-full px-3 py-2.5 border border-neutral-250 rounded-lg text-xs text-neutral-800 placeholder-neutral-400 focus:outline-none focus:border-[#C99213] focus:ring-1 focus:ring-[#C99213] transition-all bg-white font-mono uppercase font-semibold"
                    />
                    <button
                      type="button"
                      disabled={isFetchingRootfin || !sku.trim()}
                      onClick={() => void handleFetchFromRootfin()}
                      title="Fetch product details from Rootfin ERP"
                      className="px-2.5 py-2.5 bg-[#FFFBF0] hover:bg-[#FFF6DC] border border-[#E3B341] text-[#8C6A16] rounded-lg text-[10px] font-semibold font-questrial transition-colors disabled:opacity-50 cursor-pointer shrink-0 flex items-center gap-1"
                    >
                      {isFetchingRootfin ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      <span>Fetch</span>
                    </button>
                  </div>
                  {rootfinFeedback && (
                    <p
                      className={`mt-1 text-[10px] font-questrial ${
                        rootfinFeedback.type === "success" ? "text-emerald-700" : "text-rose-600"
                      }`}
                    >
                      {rootfinFeedback.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] font-medium text-neutral-700 block mb-1.5 font-questrial">
                    Category <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={mainCategory}
                      onChange={(e) => {
                        const nextMain = e.target.value;
                        setMainCategory(nextMain);
                        // Auto-select first matching subcategory
                        const matching = categories.filter((c) => resolveParentCategory(c) === nextMain);
                        setCategoryId(matching[0]?.id || "");
                      }}
                      className="w-full px-3.5 py-2.5 border border-neutral-250 rounded-lg text-xs text-neutral-800 bg-white focus:outline-none focus:border-[#C99213] focus:ring-1 focus:ring-[#C99213] transition-all appearance-none cursor-pointer pr-10 font-semibold"
                    >
                      <option value="Jewellery">Jewellery</option>
                      <option value="Bridal Footwear">Bridal Footwear</option>
                      <option value="Bridal Clutches">Bridal Clutches</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-neutral-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[11px] font-medium text-neutral-700 font-questrial">
                      Sub Category <span className="text-red-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setCatModalError(null);
                        setNewCategoryName("");
                        setShowQuickCategoryModal(true);
                      }}
                      className="text-[10px] text-[#C99213] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Create Category</span>
                    </button>
                  </div>
                  <div className="relative">
                    <select
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      disabled={categoriesLoading}
                      className="w-full px-3.5 py-2.5 border border-neutral-250 rounded-lg text-xs text-neutral-800 bg-white focus:outline-none focus:border-[#C99213] focus:ring-1 focus:ring-[#C99213] transition-all appearance-none cursor-pointer pr-10"
                    >
                      <option value="">Select Sub Category</option>
                      {filteredSubCategories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-neutral-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>
            </div>

            {/* Row 2: Selling Price & MRP */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-[11px] font-medium text-neutral-700 block mb-1.5 font-questrial">
                  Selling Price <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 text-xs font-questrial">
                    ₹
                  </span>
                  <input
                    type="number"
                    placeholder="e.g. 5500"
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value)}
                    className="w-full pl-8 pr-3.5 py-2.5 border border-neutral-250 rounded-lg text-xs text-neutral-800 placeholder-neutral-400 focus:outline-none focus:border-[#C99213] focus:ring-1 focus:ring-[#C99213] transition-all bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-medium text-neutral-700 block mb-1.5 font-questrial">
                  MRP <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 text-xs font-questrial">
                    ₹
                  </span>
                  <input
                    type="number"
                    placeholder="e.g. 5500"
                    value={mrp}
                    onChange={(e) => setMrp(e.target.value)}
                    className="w-full pl-8 pr-3.5 py-2.5 border border-neutral-250 rounded-lg text-xs text-neutral-800 placeholder-neutral-400 focus:outline-none focus:border-[#C99213] focus:ring-1 focus:ring-[#C99213] transition-all bg-white"
                  />
                </div>
              </div>
            </div>

            {/* Row 3: Stock Quantity & Short Description */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-[11px] font-medium text-neutral-700 block mb-1.5 font-questrial">
                  Stock Quantity
                </label>
                <input
                  type="number"
                  placeholder="e.g. 10"
                  value={stockQuantity}
                  onChange={(e) => setStockQuantity(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-neutral-250 rounded-lg text-xs text-neutral-800 placeholder-neutral-400 focus:outline-none focus:border-[#C99213] focus:ring-1 focus:ring-[#C99213] transition-all bg-white"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-neutral-700 block mb-1.5 font-questrial">
                  Short Description
                </label>
                <input
                  type="text"
                  placeholder="e.g. Embrace timeless elegance with the Elara Pearl Em..."
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-neutral-250 rounded-lg text-xs text-neutral-800 placeholder-neutral-400 focus:outline-none focus:border-[#C99213] focus:ring-1 focus:ring-[#C99213] transition-all bg-white"
                />
              </div>
            </div>

            {/* Product Images 4-Slot Grid */}
            <div ref={imagesSectionRef} className="pt-2 scroll-mt-6">
              <label className="text-[11px] font-medium text-neutral-700 block mb-2 font-questrial">
                Product Images <span className="text-red-500">*</span>
              </label>

              <ProductImageSlotGrid
                slots={imageSlots}
                onFileSelect={handleFileChange}
                onRemove={handleRemoveImage}
                registerInputRef={(index, el) => {
                  fileInputRefs.current[index] = el;
                }}
                onSlotClick={(index) => fileInputRefs.current[index]?.click()}
              />
            </div>
          </div>

          {/* 2. OPTIONAL VARIANTS CARD */}
          <div className="bg-white border border-neutral-200 rounded-2xl p-6 sm:p-7 shadow-2xs space-y-4">
            <div className="border-b border-neutral-100 pb-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-900 font-sans">
                Optional Variants
              </h2>
              <p className="text-[10px] text-neutral-400 font-questrial mt-0.5">
                Use only for footwear, bangles, bracelets , or color options
              </p>
            </div>

            <div className="space-y-4">
              {variantRows.map((row, index) => {
                const isColor =
                  row.optionName.toLowerCase() === "color" ||
                  row.optionName.toLowerCase() === "colour";
                const colors = row.values
                  .split(",")
                  .map((v) => v.trim())
                  .filter(Boolean);

                return (
                  <div
                    key={index}
                    className="p-4 bg-neutral-50/50 rounded-xl border border-neutral-200/90 space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      <div className="sm:col-span-4">
                        <label className="text-[10px] font-medium text-neutral-600 block mb-1 font-questrial">
                          Option Name
                        </label>
                        <div className="relative">
                          <select
                            value={row.optionName}
                            onChange={(e) => handleVariantChange(index, "optionName", e.target.value)}
                            className="w-full px-3 py-2 border border-neutral-250 rounded-lg text-xs text-neutral-800 bg-white focus:outline-none focus:border-[#C99213] transition-all appearance-none cursor-pointer pr-8"
                          >
                            <option value="Color">Color</option>
                            <option value="Size">Size</option>
                            <option value="Bangle Size">Bangle Size</option>
                            <option value="Length">Length</option>
                            <option value="Material">Material</option>
                          </select>
                          <ChevronDown className="w-3.5 h-3.5 text-neutral-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                      </div>

                      <div className="sm:col-span-7">
                        <label className="text-[10px] font-medium text-neutral-600 block mb-1 font-questrial">
                          Values (Comma Separated)
                        </label>
                        <input
                          type="text"
                          placeholder={isColor ? "e.g. Gold, Rose Gold, Silver" : "e.g. 36, 38, 40"}
                          value={row.values}
                          onChange={(e) => handleVariantChange(index, "values", e.target.value)}
                          className="w-full px-3 py-2 border border-neutral-250 rounded-lg text-xs text-neutral-800 placeholder-neutral-400 focus:outline-none focus:border-[#C99213] transition-all bg-white"
                        />
                      </div>

                      <div className="sm:col-span-1 flex justify-center pb-1">
                        {variantRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveVariantRow(index)}
                            className="text-neutral-400 hover:text-rose-600 p-1.5 transition-colors cursor-pointer"
                            title="Remove option"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Color Variant Images section when Option Name is Color */}
                    {isColor && (
                      <div className="pt-3 border-t border-neutral-200/80 space-y-3.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-md bg-[#FFFBF0] border border-[#E3B341]/40 flex items-center justify-center text-[#8C6A16]">
                              <ImageIcon className="w-3.5 h-3.5" />
                            </div>
                            <div>
                              <span className="text-[11px] font-bold text-neutral-800 uppercase tracking-wider font-sans">
                                Variant Images {colors.length > 0 && `(${colors.length} Variants)`}
                              </span>
                              <p className="text-[10px] text-neutral-400 font-questrial">
                                Upload dedicated Primary, Hover, and Gallery photos for each color variant
                              </p>
                            </div>
                          </div>

                          {colors.length > 1 && (
                            <div className="flex items-center gap-1 bg-neutral-100/90 p-1 rounded-lg border border-neutral-200 flex-wrap">
                              <button
                                type="button"
                                onClick={() => setSelectedColorTab("ALL")}
                                className={`px-2.5 py-1 text-[10px] font-medium rounded-md transition-all cursor-pointer ${selectedColorTab === "ALL"
                                  ? "bg-white text-neutral-900 shadow-2xs font-semibold"
                                  : "text-neutral-500 hover:text-neutral-800"
                                  }`}
                              >
                                All Variants
                              </button>
                              {colors.map((c) => {
                                const cKey = c.toLowerCase();
                                const uploadedCount = (variantImages[cKey] || []).filter(
                                  (s) => s.previewUrl || s.url
                                ).length;
                                return (
                                  <button
                                    key={c}
                                    type="button"
                                    onClick={() => setSelectedColorTab(c)}
                                    className={`px-2.5 py-1 text-[10px] font-medium rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${selectedColorTab === c
                                      ? "bg-white text-[#8C6A16] font-semibold shadow-2xs border border-[#E3B341]/30"
                                      : "text-neutral-600 hover:text-neutral-900"
                                      }`}
                                  >
                                    <span>{c}</span>
                                    <span
                                      className={`text-[9px] px-1 py-0.2 rounded-full ${uploadedCount > 0
                                        ? "bg-[#FFFBF0] text-[#8C6A16] border border-[#E3B341]/40 font-semibold"
                                        : "bg-neutral-200 text-neutral-500"
                                        }`}
                                    >
                                      {uploadedCount}/4
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {colors.length === 0 ? (
                          <div className="p-4 text-center rounded-xl border border-dashed border-neutral-300 bg-white text-xs text-neutral-500 font-questrial">
                            Type color names above separated by commas (e.g.{" "}
                            <span className="font-semibold text-neutral-800">Gold, Rose Gold, Silver</span>) to configure images for each variant.
                          </div>
                        ) : (
                          <div className="space-y-4">
                            {colors
                              .filter((color) => selectedColorTab === "ALL" || selectedColorTab === color)
                              .map((color) => {
                                const key = color.toLowerCase();
                                const slots = variantImages[key] || createDefaultVariantSlots();
                                const uploadedCount = slots.filter((s) => s.previewUrl || s.url).length;

                                return (
                                  <div
                                    key={color}
                                    className="bg-white border border-neutral-200/90 rounded-xl p-4 sm:p-5 shadow-2xs space-y-3.5 transition-all hover:border-neutral-300"
                                  >
                                    {/* Variant Header */}
                                    <div className="flex items-center justify-between pb-2.5 border-b border-neutral-100">
                                      <div className="flex items-center gap-2">
                                        <span className="w-2.5 h-2.5 rounded-full bg-[#C99213]" />
                                        <span className="text-xs font-bold text-neutral-900 font-sans tracking-wide uppercase">
                                          {color} Variant Images
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <span
                                          className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${uploadedCount > 0
                                            ? "bg-amber-50 text-amber-800 border-amber-200"
                                            : "bg-neutral-100 text-neutral-500 border-neutral-200"
                                            }`}
                                        >
                                          {uploadedCount}/4 uploaded
                                        </span>
                                      </div>
                                    </div>

                                    {/* 4-Slot Grid (Identical to Product Images * grid) */}
                                    <ProductImageSlotGrid
                                      slots={slots}
                                      onFileSelect={(slotIndex, file) => handleVariantSlotChange(color, slotIndex, file)}
                                      onRemove={(slotIndex, e) => handleRemoveVariantSlot(color, slotIndex, e)}
                                      registerInputRef={(slotIndex, el) => {
                                        variantFileInputRefs.current[`${key}-${slotIndex}`] = el;
                                      }}
                                      onSlotClick={(slotIndex) =>
                                        variantFileInputRefs.current[`${key}-${slotIndex}`]?.click()
                                      }
                                      altPrefix={color}
                                      removeButtonTitlePrefix={color}
                                      removeButtonCursorPointer
                                    />
                                  </div>
                                );
                              })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleAddVariantRow}
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-neutral-300 hover:border-neutral-400 text-neutral-700 rounded-lg text-xs font-questrial transition-colors cursor-pointer bg-white"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Variant Option</span>
            </button>
          </div>

          {/* 3. PUBLISHING TOGGLES CARD */}
          <div className="bg-white border border-neutral-200 rounded-2xl p-6 sm:p-7 shadow-2xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-900 font-sans">
                Publishing
              </h2>

              <div className="flex flex-wrap items-center gap-6 sm:gap-8">
                {/* Show on Homepage */}
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <div
                    onClick={() => setShowOnHomepage(!showOnHomepage)}
                    className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors duration-250 ${showOnHomepage ? "bg-[#C99213]" : "bg-neutral-300"
                      }`}
                  >
                    <div
                      className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-250 ${showOnHomepage ? "translate-x-4" : "translate-x-0"
                        }`}
                    />
                  </div>
                  <span className="text-xs font-questrial text-neutral-700">Show on Homepage</span>
                </label>

                {/* Featured Product */}
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <div
                    onClick={() => setFeaturedProduct(!featuredProduct)}
                    className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors duration-250 ${featuredProduct ? "bg-[#C99213]" : "bg-neutral-300"
                      }`}
                  >
                    <div
                      className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-250 ${featuredProduct ? "translate-x-4" : "translate-x-0"
                        }`}
                    />
                  </div>
                  <span className="text-xs font-questrial text-neutral-700">Featured Product</span>
                </label>

                {/* New Arrival */}
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <div
                    onClick={() => setNewArrival(!newArrival)}
                    className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors duration-250 ${newArrival ? "bg-[#C99213]" : "bg-neutral-300"
                      }`}
                  >
                    <div
                      className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-250 ${newArrival ? "translate-x-4" : "translate-x-0"
                        }`}
                    />
                  </div>
                  <span className="text-xs font-questrial text-neutral-700">New Arrival</span>
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* ============================================================== */}
        {/* RIGHT COLUMN: LIVE CUSTOMER CATALOG PREVIEW                    */}
        {/* ============================================================== */}
        <ProductLivePreview
          productName={productName}
          shortDescription={shortDescription}
          sellNum={sellNum}
          mrpNum={mrpNum}
          discountPercent={discountPercent}
          imageSlots={imageSlots}
          previewSlots={previewSlots}
          primaryDisplayImage={primaryDisplayImage}
          allColorVariants={allColorVariants}
          variantImages={variantImages}
          activePreviewColor={activePreviewColor}
          onSelectPreviewColor={setActivePreviewColor}
        />
      </div>

      {/* Quick Create Category Modal */}
      {showQuickCategoryModal && (
        <QuickCreateCategoryModal
          mainCategory={mainCategory}
          newCategoryName={newCategoryName}
          onNewCategoryNameChange={setNewCategoryName}
          isCreatingCat={isCreatingCat}
          catModalError={catModalError}
          onClose={() => setShowQuickCategoryModal(false)}
          onSubmit={handleQuickCreateCategory}
        />
      )}
    </div>
  );
}

