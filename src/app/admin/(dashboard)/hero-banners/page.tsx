'use client';

import React, { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import { upload } from '@vercel/blob/client';
import {
  Image as ImageIcon,
  Film,
  Play,
  UploadCloud,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ExternalLink,
  Trash2,
  Power,
  Info,
  Loader2,
  Plus,
  X,
  Clock,
  ArrowUpDown,
  Edit2,
  RefreshCw,
  Monitor,
  Smartphone,
  Sparkles,
  AlignLeft,
  AlignCenter,
  AlignRight,
} from 'lucide-react';
import { AdminHeader } from '@/components/admin/AdminHeader';

interface BannerItem {
  _id: string;
  mediaType?: 'image' | 'video';
  title: string;
  imageUrl: string;
  mobileImageUrl?: string;
  desktopVideoUrl?: string;
  mobileVideoUrl?: string;
  desktopPosterUrl?: string;
  mobilePosterUrl?: string;
  maxVideoDurationSeconds?: number;
  linkUrl?: string;
  overlayEnabled?: boolean;
  overlaySubheading?: string;
  overlayHeading?: string;
  discountText?: string;
  overlayDescription?: string;
  ctaText?: string;
  ctaUrl?: string;
  textAlignment?: 'left' | 'center' | 'right';
  textColor?: string;
  isActive: boolean;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
}

interface UploadLimits {
  imageMaxBytes: number;
  desktopVideoMaxBytes: number;
  mobileVideoMaxBytes: number;
}

const VALID_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
const VALID_VIDEO_TYPES = ['video/mp4', 'video/webm'];
const DEFAULT_LIMITS: UploadLimits = {
  imageMaxBytes: 5 * 1024 * 1024,
  desktopVideoMaxBytes: 20 * 1024 * 1024,
  mobileVideoMaxBytes: 10 * 1024 * 1024,
};

function isValidMediaExtension(filename: string, allowedExts: string[]): boolean {
  const lower = filename.toLowerCase();
  return allowedExts.some((ext) => lower.endsWith(ext));
}

function formatMb(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

export default function AdminHeroBannersPage() {
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [activeCount, setActiveCount] = useState(0);
  const [maxActive, setMaxActive] = useState(5);

  const [blobConfigured, setBlobConfigured] = useState(false);
  const [uploadLimits, setUploadLimits] = useState<UploadLimits>(DEFAULT_LIMITS);
  const [uploadProgress, setUploadProgress] = useState<{ label: string; percent: number } | null>(null);

  // On-demand admin video preview modal (avoids autoplaying all videos in listing)
  const [previewModalBanner, setPreviewModalBanner] = useState<BannerItem | null>(null);

  // Form core state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState<BannerItem | null>(null);
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [title, setTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [displayOrder, setDisplayOrder] = useState<number>(0);
  const [isActive, setIsActive] = useState(true);
  const [maxVideoDurationSeconds, setMaxVideoDurationSeconds] = useState<number>(30);

  // Image Banner state — Desktop
  const [useUrlInput, setUseUrlInput] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string>('');

  // Image Banner state — Mobile
  const [useMobileUrlInput, setUseMobileUrlInput] = useState(false);
  const [mobileImageUrlInput, setMobileImageUrlInput] = useState('');
  const [selectedMobileFile, setSelectedMobileFile] = useState<File | null>(null);
  const [mobileFilePreview, setMobileFilePreview] = useState<string>('');
  const [removeMobileImage, setRemoveMobileImage] = useState(false);

  // Video Banner state — Desktop Video
  const [useDesktopVideoUrlInput, setUseDesktopVideoUrlInput] = useState(false);
  const [desktopVideoUrlInput, setDesktopVideoUrlInput] = useState('');
  const [selectedDesktopVideoFile, setSelectedDesktopVideoFile] = useState<File | null>(null);
  const [desktopVideoPreview, setDesktopVideoPreview] = useState<string>('');

  // Video Banner state — Mobile Video (Optional)
  const [useMobileVideoUrlInput, setUseMobileVideoUrlInput] = useState(false);
  const [mobileVideoUrlInput, setMobileVideoUrlInput] = useState('');
  const [selectedMobileVideoFile, setSelectedMobileVideoFile] = useState<File | null>(null);
  const [mobileVideoPreview, setMobileVideoPreview] = useState<string>('');
  const [removeMobileVideo, setRemoveMobileVideo] = useState(false);

  // Video Banner state — Desktop Poster (Optional)
  const [useDesktopPosterUrlInput, setUseDesktopPosterUrlInput] = useState(false);
  const [desktopPosterUrlInput, setDesktopPosterUrlInput] = useState('');
  const [selectedDesktopPosterFile, setSelectedDesktopPosterFile] = useState<File | null>(null);
  const [desktopPosterPreview, setDesktopPosterPreview] = useState<string>('');
  const [removeDesktopPoster, setRemoveDesktopPoster] = useState(false);

  // Video Banner state — Mobile Poster (Optional)
  const [useMobilePosterUrlInput, setUseMobilePosterUrlInput] = useState(false);
  const [mobilePosterUrlInput, setMobilePosterUrlInput] = useState('');
  const [selectedMobilePosterFile, setSelectedMobilePosterFile] = useState<File | null>(null);
  const [mobilePosterPreview, setMobilePosterPreview] = useState<string>('');
  const [removeMobilePoster, setRemoveMobilePoster] = useState(false);

  // Optional Overlay Text & CTA state
  const [overlayEnabled, setOverlayEnabled] = useState(false);
  const [overlaySubheading, setOverlaySubheading] = useState('');
  const [overlayHeading, setOverlayHeading] = useState('');
  const [discountText, setDiscountText] = useState('');
  const [overlayDescription, setOverlayDescription] = useState('');
  const [ctaText, setCtaText] = useState('');
  const [ctaUrl, setCtaUrl] = useState('');
  const [textAlignment, setTextAlignment] = useState<'left' | 'center' | 'right'>('left');
  const [textColor, setTextColor] = useState('#ffffff');

  // Notifications
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const mobileFileInputRef = useRef<HTMLInputElement>(null);
  const desktopVideoInputRef = useRef<HTMLInputElement>(null);
  const mobileVideoInputRef = useRef<HTMLInputElement>(null);
  const desktopPosterInputRef = useRef<HTMLInputElement>(null);
  const mobilePosterInputRef = useRef<HTMLInputElement>(null);

  const revokeIfBlob = (url: string) => {
    if (url && url.startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }
  };

  const fetchBanners = async () => {
    try {
      const res = await fetch('/api/admin/hero-banners');
      const data = await res.json();
      if (data.success && data.data) {
        setBanners(data.data.banners || []);
        setActiveCount(data.data.activeCount || 0);
        setMaxActive(data.data.maxActive || 5);
      } else {
        setErrorMessage(data.error || 'Failed to load hero banners');
      }
    } catch {
      setErrorMessage('Network error while loading hero banners');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      try {
        const [bannersRes, uploadRes] = await Promise.all([
          fetch('/api/admin/hero-banners'),
          fetch('/api/admin/hero-banners/upload'),
        ]);
        const data = await bannersRes.json();
        if (!ignore && data.success && data.data) {
          setBanners(data.data.banners || []);
          setActiveCount(data.data.activeCount || 0);
          setMaxActive(data.data.maxActive || 5);
        }
        if (uploadRes.ok) {
          const uploadData = await uploadRes.json();
          if (!ignore && uploadData.success && uploadData.data) {
            setBlobConfigured(Boolean(uploadData.data.blobConfigured));
            if (uploadData.data.limits) {
              setUploadLimits(uploadData.data.limits);
            }
          }
        }
      } catch {
        if (!ignore) setErrorMessage('Network error while loading hero banners');
      } finally {
        if (!ignore) setLoading(false);
      }
    };
    load();
    return () => {
      ignore = true;
    };
  }, []);

  const validateAndSetImageFile = (
    file: File | undefined,
    limitBytes: number,
    label: string,
    setFile: (f: File | null) => void,
    currentPreview: string,
    setPreview: (p: string) => void,
    clearRemoved?: () => void
  ) => {
    if (!file) return;
    if (file.size <= 0) {
      setErrorMessage(`${label} file is empty.`);
      return;
    }
    if (file.size > limitBytes) {
      setErrorMessage(`${label} exceeds the ${formatMb(limitBytes)} limit.`);
      return;
    }
    const validType =
      VALID_IMAGE_TYPES.includes(file.type.toLowerCase()) ||
      isValidMediaExtension(file.name, ['.jpg', '.jpeg', '.png', '.webp']);
    if (!validType) {
      setErrorMessage(`Invalid ${label.toLowerCase()} type. Please upload a JPG, JPEG, PNG, or WebP image.`);
      return;
    }
    setErrorMessage(null);
    setFile(file);
    clearRemoved?.();
    revokeIfBlob(currentPreview);
    setPreview(URL.createObjectURL(file));
  };

  const validateAndSetVideoFile = (
    file: File | undefined,
    variant: 'desktop' | 'mobile',
    setFile: (f: File | null) => void,
    currentPreview: string,
    setPreview: (p: string) => void,
    clearRemoved?: () => void
  ) => {
    if (!file) return;
    if (!blobConfigured) {
      setErrorMessage(
        'Direct video file upload requires Vercel Blob Storage (BLOB_READ_WRITE_TOKEN). Switch to URL mode to link a hosted MP4/WebM video.'
      );
      return;
    }
    if (file.size <= 0) {
      setErrorMessage('Uploaded video file is empty.');
      return;
    }
    const limitBytes =
      variant === 'desktop' ? uploadLimits.desktopVideoMaxBytes : uploadLimits.mobileVideoMaxBytes;
    if (file.size > limitBytes) {
      setErrorMessage(
        `${variant === 'desktop' ? 'Desktop' : 'Mobile'} video exceeds the ${formatMb(limitBytes)} limit.`
      );
      return;
    }
    const validType =
      VALID_VIDEO_TYPES.includes(file.type.toLowerCase()) ||
      isValidMediaExtension(file.name, ['.mp4', '.webm']);
    if (!validType) {
      setErrorMessage('Invalid video format. Only MP4 and WebM videos are supported.');
      return;
    }
    setErrorMessage(null);
    setFile(file);
    clearRemoved?.();
    revokeIfBlob(currentPreview);
    setPreview(URL.createObjectURL(file));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    validateAndSetImageFile(
      e.target.files?.[0],
      uploadLimits.imageMaxBytes,
      'Desktop image',
      setSelectedFile,
      filePreview,
      setFilePreview
    );
  };

  const handleMobileFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    validateAndSetImageFile(
      e.target.files?.[0],
      uploadLimits.imageMaxBytes,
      'Mobile image',
      setSelectedMobileFile,
      mobileFilePreview,
      setMobileFilePreview,
      () => setRemoveMobileImage(false)
    );
  };

  const handleDesktopVideoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    validateAndSetVideoFile(
      e.target.files?.[0],
      'desktop',
      setSelectedDesktopVideoFile,
      desktopVideoPreview,
      setDesktopVideoPreview
    );
  };

  const handleMobileVideoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    validateAndSetVideoFile(
      e.target.files?.[0],
      'mobile',
      setSelectedMobileVideoFile,
      mobileVideoPreview,
      setMobileVideoPreview,
      () => setRemoveMobileVideo(false)
    );
  };

  const handleDesktopPosterChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    validateAndSetImageFile(
      e.target.files?.[0],
      uploadLimits.imageMaxBytes,
      'Desktop poster',
      setSelectedDesktopPosterFile,
      desktopPosterPreview,
      setDesktopPosterPreview,
      () => setRemoveDesktopPoster(false)
    );
  };

  const handleMobilePosterChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    validateAndSetImageFile(
      e.target.files?.[0],
      uploadLimits.imageMaxBytes,
      'Mobile poster',
      setSelectedMobilePosterFile,
      mobilePosterPreview,
      setMobilePosterPreview,
      () => setRemoveMobilePoster(false)
    );
  };

  const handleRemoveMobileImage = () => {
    setSelectedMobileFile(null);
    revokeIfBlob(mobileFilePreview);
    setMobileFilePreview('');
    setMobileImageUrlInput('');
    setRemoveMobileImage(true);
    if (mobileFileInputRef.current) mobileFileInputRef.current.value = '';
  };

  const handleRemoveMobileVideo = () => {
    setSelectedMobileVideoFile(null);
    revokeIfBlob(mobileVideoPreview);
    setMobileVideoPreview('');
    setMobileVideoUrlInput('');
    setRemoveMobileVideo(true);
    if (mobileVideoInputRef.current) mobileVideoInputRef.current.value = '';
  };

  const handleRemoveDesktopPoster = () => {
    setSelectedDesktopPosterFile(null);
    revokeIfBlob(desktopPosterPreview);
    setDesktopPosterPreview('');
    setDesktopPosterUrlInput('');
    setRemoveDesktopPoster(true);
    if (desktopPosterInputRef.current) desktopPosterInputRef.current.value = '';
  };

  const handleRemoveMobilePoster = () => {
    setSelectedMobilePosterFile(null);
    revokeIfBlob(mobilePosterPreview);
    setMobilePosterPreview('');
    setMobilePosterUrlInput('');
    setRemoveMobilePoster(true);
    if (mobilePosterInputRef.current) mobilePosterInputRef.current.value = '';
  };

  const handleResetForm = () => {
    setMediaType('image');
    setTitle('');
    setLinkUrl('');
    setDisplayOrder(0);
    setIsActive(true);
    setMaxVideoDurationSeconds(30);
    setUploadProgress(null);

    setSelectedFile(null);
    revokeIfBlob(filePreview);
    setFilePreview('');
    setImageUrlInput('');
    setUseUrlInput(false);

    setSelectedMobileFile(null);
    revokeIfBlob(mobileFilePreview);
    setMobileFilePreview('');
    setMobileImageUrlInput('');
    setUseMobileUrlInput(false);
    setRemoveMobileImage(false);

    setSelectedDesktopVideoFile(null);
    revokeIfBlob(desktopVideoPreview);
    setDesktopVideoPreview('');
    setDesktopVideoUrlInput('');
    setUseDesktopVideoUrlInput(false);

    setSelectedMobileVideoFile(null);
    revokeIfBlob(mobileVideoPreview);
    setMobileVideoPreview('');
    setMobileVideoUrlInput('');
    setUseMobileVideoUrlInput(false);
    setRemoveMobileVideo(false);

    setSelectedDesktopPosterFile(null);
    revokeIfBlob(desktopPosterPreview);
    setDesktopPosterPreview('');
    setDesktopPosterUrlInput('');
    setUseDesktopPosterUrlInput(false);
    setRemoveDesktopPoster(false);

    setSelectedMobilePosterFile(null);
    revokeIfBlob(mobilePosterPreview);
    setMobilePosterPreview('');
    setMobilePosterUrlInput('');
    setUseMobilePosterUrlInput(false);
    setRemoveMobilePoster(false);

    setOverlayEnabled(false);
    setOverlaySubheading('');
    setOverlayHeading('');
    setDiscountText('');
    setOverlayDescription('');
    setCtaText('');
    setCtaUrl('');
    setTextAlignment('left');
    setTextColor('#ffffff');

    setEditingBanner(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (mobileFileInputRef.current) mobileFileInputRef.current.value = '';
    if (desktopVideoInputRef.current) desktopVideoInputRef.current.value = '';
    if (mobileVideoInputRef.current) mobileVideoInputRef.current.value = '';
    if (desktopPosterInputRef.current) desktopPosterInputRef.current.value = '';
    if (mobilePosterInputRef.current) mobilePosterInputRef.current.value = '';
    setIsFormOpen(false);
  };

  const handleStartEdit = (banner: BannerItem) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setEditingBanner(banner);
    const resolvedType = banner.mediaType === 'video' ? 'video' : 'image';
    setMediaType(resolvedType);
    setTitle(banner.title);
    setLinkUrl(banner.linkUrl || '');
    setDisplayOrder(banner.displayOrder || 0);
    setIsActive(banner.isActive);
    setMaxVideoDurationSeconds(banner.maxVideoDurationSeconds ?? 30);

    // Image state
    setSelectedFile(null);
    revokeIfBlob(filePreview);
    const isDesktopLocal = banner.imageUrl?.startsWith('/uploads/');
    setUseUrlInput(Boolean(banner.imageUrl) && !isDesktopLocal);
    setImageUrlInput(banner.imageUrl || '');
    setFilePreview(banner.imageUrl || '');

    setSelectedMobileFile(null);
    revokeIfBlob(mobileFilePreview);
    const hasMobile = Boolean(banner.mobileImageUrl && banner.mobileImageUrl.trim() !== '');
    const isMobileLocal = banner.mobileImageUrl?.startsWith('/uploads/');
    setUseMobileUrlInput(hasMobile && !isMobileLocal);
    setMobileImageUrlInput(banner.mobileImageUrl || '');
    setMobileFilePreview(banner.mobileImageUrl || '');
    setRemoveMobileImage(false);

    // Video state
    setSelectedDesktopVideoFile(null);
    revokeIfBlob(desktopVideoPreview);
    setUseDesktopVideoUrlInput(Boolean(banner.desktopVideoUrl));
    setDesktopVideoUrlInput(banner.desktopVideoUrl || '');
    setDesktopVideoPreview(banner.desktopVideoUrl || '');

    setSelectedMobileVideoFile(null);
    revokeIfBlob(mobileVideoPreview);
    setUseMobileVideoUrlInput(Boolean(banner.mobileVideoUrl));
    setMobileVideoUrlInput(banner.mobileVideoUrl || '');
    setMobileVideoPreview(banner.mobileVideoUrl || '');
    setRemoveMobileVideo(false);

    setSelectedDesktopPosterFile(null);
    revokeIfBlob(desktopPosterPreview);
    const hasDesktopPoster = Boolean(banner.desktopPosterUrl && banner.desktopPosterUrl.trim() !== '');
    setUseDesktopPosterUrlInput(hasDesktopPoster && !banner.desktopPosterUrl?.startsWith('/uploads/'));
    setDesktopPosterUrlInput(banner.desktopPosterUrl || '');
    setDesktopPosterPreview(banner.desktopPosterUrl || '');
    setRemoveDesktopPoster(false);

    setSelectedMobilePosterFile(null);
    revokeIfBlob(mobilePosterPreview);
    const hasMobilePoster = Boolean(banner.mobilePosterUrl && banner.mobilePosterUrl.trim() !== '');
    setUseMobilePosterUrlInput(hasMobilePoster && !banner.mobilePosterUrl?.startsWith('/uploads/'));
    setMobilePosterUrlInput(banner.mobilePosterUrl || '');
    setMobilePosterPreview(banner.mobilePosterUrl || '');
    setRemoveMobilePoster(false);

    // Overlay state
    setOverlayEnabled(Boolean(banner.overlayEnabled));
    setOverlaySubheading(banner.overlaySubheading || '');
    setOverlayHeading(banner.overlayHeading || '');
    setDiscountText(banner.discountText || '');
    setOverlayDescription(banner.overlayDescription || '');
    setCtaText(banner.ctaText || '');
    setCtaUrl(banner.ctaUrl || '');
    setTextAlignment(banner.textAlignment || 'left');
    setTextColor(banner.textColor || '#ffffff');

    setIsFormOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const uploadVideoViaBlob = async (
    file: File,
    variant: 'desktop-video' | 'mobile-video',
    label: string
  ): Promise<string> => {
    const safeName = file.name.toLowerCase().replace(/[^a-z0-9._-]/g, '-');
    setUploadProgress({ label, percent: 0 });
    const blob = await upload(`banners/${safeName}`, file, {
      access: 'public',
      handleUploadUrl: '/api/admin/hero-banners/upload',
      clientPayload: JSON.stringify({ variant }),
      multipart: file.size > 4 * 1024 * 1024,
      onUploadProgress: ({ percentage }) => {
        setUploadProgress({ label, percent: Math.round(percentage) });
      },
    });
    return blob.url;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!title.trim()) {
      setErrorMessage('Please enter a banner title.');
      return;
    }

    if (mediaType === 'image') {
      if (!editingBanner || editingBanner.mediaType === 'video') {
        if (!useUrlInput && !selectedFile) {
          setErrorMessage('Please select a desktop image file to upload.');
          return;
        }
        if (useUrlInput && !imageUrlInput.trim()) {
          setErrorMessage('Please enter a desktop image URL.');
          return;
        }
      }
    } else {
      const hasDesktopVideo =
        Boolean(selectedDesktopVideoFile) ||
        Boolean(desktopVideoUrlInput.trim()) ||
        Boolean(editingBanner?.desktopVideoUrl);
      if (!hasDesktopVideo) {
        setErrorMessage('Please upload an MP4/WebM desktop video or enter a hosted HTTPS video URL.');
        return;
      }
      if (!useDesktopVideoUrlInput && !selectedDesktopVideoFile && !editingBanner?.desktopVideoUrl) {
        setErrorMessage('Please select a desktop video file to upload.');
        return;
      }
      if (useDesktopVideoUrlInput && !desktopVideoUrlInput.trim() && !selectedDesktopVideoFile) {
        setErrorMessage('Please enter a desktop video URL.');
        return;
      }
    }

    try {
      setActionLoading(true);

      let uploadedDesktopVideoUrl = useDesktopVideoUrlInput ? desktopVideoUrlInput.trim() : desktopVideoUrlInput.trim();
      let uploadedMobileVideoUrl = useMobileVideoUrlInput ? mobileVideoUrlInput.trim() : mobileVideoUrlInput.trim();

      if (mediaType === 'video') {
        if (selectedDesktopVideoFile) {
          uploadedDesktopVideoUrl = await uploadVideoViaBlob(
            selectedDesktopVideoFile,
            'desktop-video',
            'Uploading Desktop Video...'
          );
        }
        if (selectedMobileVideoFile) {
          uploadedMobileVideoUrl = await uploadVideoViaBlob(
            selectedMobileVideoFile,
            'mobile-video',
            'Uploading Mobile Video...'
          );
        }
      }

      setUploadProgress({ label: 'Saving banner configuration...', percent: 100 });

      const url = editingBanner
        ? `/api/admin/hero-banners/${editingBanner._id}`
        : '/api/admin/hero-banners';
      const method = editingBanner ? 'PATCH' : 'POST';

      const hasFileUploads =
        Boolean(selectedFile) ||
        Boolean(selectedMobileFile) ||
        Boolean(selectedDesktopPosterFile) ||
        Boolean(selectedMobilePosterFile);

      let res: Response;

      if (hasFileUploads) {
        const formData = new FormData();
        formData.append('mediaType', mediaType);
        formData.append('title', title.trim());
        formData.append('linkUrl', linkUrl.trim());
        formData.append('displayOrder', String(displayOrder));
        formData.append('isActive', String(isActive));
        formData.append('maxVideoDurationSeconds', String(maxVideoDurationSeconds));

        formData.append('overlayEnabled', String(overlayEnabled));
        formData.append('overlaySubheading', overlaySubheading.trim());
        formData.append('overlayHeading', overlayHeading.trim());
        formData.append('discountText', discountText.trim());
        formData.append('overlayDescription', overlayDescription.trim());
        formData.append('ctaText', ctaText.trim());
        formData.append('ctaUrl', ctaUrl.trim());
        formData.append('textAlignment', textAlignment);
        formData.append('textColor', textColor);

        if (mediaType === 'image') {
          if (selectedFile) {
            formData.append('file', selectedFile);
          } else if (useUrlInput && imageUrlInput.trim()) {
            formData.append('imageUrl', imageUrlInput.trim());
          }
          if (selectedMobileFile) {
            formData.append('mobileFile', selectedMobileFile);
          } else if (useMobileUrlInput && mobileImageUrlInput.trim()) {
            formData.append('mobileImageUrl', mobileImageUrlInput.trim());
          }
          if (removeMobileImage) formData.append('removeMobileImage', 'true');
        } else {
          if (uploadedDesktopVideoUrl) formData.append('desktopVideoUrl', uploadedDesktopVideoUrl);
          if (removeMobileVideo) {
            formData.append('removeMobileVideo', 'true');
          } else if (uploadedMobileVideoUrl) {
            formData.append('mobileVideoUrl', uploadedMobileVideoUrl);
          }
          if (selectedDesktopPosterFile) {
            formData.append('desktopPosterFile', selectedDesktopPosterFile);
          } else if (removeDesktopPoster) {
            formData.append('removeDesktopPoster', 'true');
          } else if (useDesktopPosterUrlInput && desktopPosterUrlInput.trim()) {
            formData.append('desktopPosterUrl', desktopPosterUrlInput.trim());
          }
          if (selectedMobilePosterFile) {
            formData.append('mobilePosterFile', selectedMobilePosterFile);
          } else if (removeMobilePoster) {
            formData.append('removeMobilePoster', 'true');
          } else if (useMobilePosterUrlInput && mobilePosterUrlInput.trim()) {
            formData.append('mobilePosterUrl', mobilePosterUrlInput.trim());
          }
        }

        res = await fetch(url, { method, body: formData });
      } else {
        const payload: Record<string, unknown> = {
          mediaType,
          title: title.trim(),
          linkUrl: linkUrl.trim(),
          displayOrder,
          isActive,
          maxVideoDurationSeconds,
          overlayEnabled,
          overlaySubheading: overlaySubheading.trim(),
          overlayHeading: overlayHeading.trim(),
          discountText: discountText.trim(),
          overlayDescription: overlayDescription.trim(),
          ctaText: ctaText.trim(),
          ctaUrl: ctaUrl.trim(),
          textAlignment,
          textColor,
        };

        if (mediaType === 'image') {
          if (useUrlInput && imageUrlInput.trim()) payload.imageUrl = imageUrlInput.trim();
          if (useMobileUrlInput && mobileImageUrlInput.trim()) payload.mobileImageUrl = mobileImageUrlInput.trim();
          if (removeMobileImage) payload.removeMobileImage = true;
        } else {
          if (uploadedDesktopVideoUrl) payload.desktopVideoUrl = uploadedDesktopVideoUrl;
          if (removeMobileVideo) {
            payload.removeMobileVideo = true;
          } else if (uploadedMobileVideoUrl) {
            payload.mobileVideoUrl = uploadedMobileVideoUrl;
          }
          if (removeDesktopPoster) {
            payload.removeDesktopPoster = true;
          } else if (useDesktopPosterUrlInput && desktopPosterUrlInput.trim()) {
            payload.desktopPosterUrl = desktopPosterUrlInput.trim();
          }
          if (removeMobilePoster) {
            payload.removeMobilePoster = true;
          } else if (useMobilePosterUrlInput && mobilePosterUrlInput.trim()) {
            payload.mobilePosterUrl = mobilePosterUrlInput.trim();
          }
        }

        res = await fetch(url, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }

      const data = await res.json();
      if (data.success) {
        setSuccessMessage(
          data.data?.message || (editingBanner ? 'Banner updated successfully' : 'Banner saved successfully')
        );
        handleResetForm();
        await fetchBanners();
      } else {
        setErrorMessage(data.error || 'Failed to save banner');
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'An unexpected error occurred while uploading or saving the banner.'
      );
    } finally {
      setActionLoading(false);
      setUploadProgress(null);
    }
  };

  const handleToggleStatus = async (banner: BannerItem) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const nextStatus = !banner.isActive;
      const res = await fetch(`/api/admin/hero-banners/${banner._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: nextStatus }),
      });
      const data = await res.json();
      if (data.success) {
        setSuccessMessage(data.data?.message || `Banner ${nextStatus ? 'activated' : 'deactivated'} successfully`);
        await fetchBanners();
      } else {
        setErrorMessage(data.error || 'Failed to update banner status');
      }
    } catch {
      setErrorMessage('Network error while updating banner status');
    }
  };

  const handleDelete = async (banner: BannerItem) => {
    if (!window.confirm(`Are you sure you want to permanently delete "${banner.title}"?`)) {
      return;
    }

    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await fetch(`/api/admin/hero-banners/${banner._id}?permanent=true`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data.success) {
        setSuccessMessage('Banner deleted successfully');
        await fetchBanners();
      } else {
        setErrorMessage(data.error || 'Failed to delete banner');
      }
    } catch {
      setErrorMessage('Network error while deleting banner');
    }
  };

  const isAtCapacity = activeCount >= maxActive;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <AdminHeader
        title="Hero Banners"
        subtitle="Manage image and video slides for the homepage hero carousel (Max 5 active banners combined)."
      />

      {/* Capacity & Stats Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center shrink-0">
            <Film size={24} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold text-slate-900">Hero Carousel Status</h2>
              <span
                className={`text-xs px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                  isAtCapacity
                    ? 'bg-amber-100 text-amber-800 border border-amber-200'
                    : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                }`}
              >
                Active: {activeCount} / {maxActive}
              </span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                  blobConfigured
                    ? 'bg-sky-50 text-sky-700 border border-sky-200'
                    : 'bg-slate-100 text-slate-600 border border-slate-200'
                }`}
              >
                {blobConfigured ? 'Vercel Blob Connected' : 'Blob Token Not Set (URL Mode for Videos)'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Total created banners: {banners.length} (supports mixed image and MP4/WebM video slides).
            </p>
          </div>
        </div>

        <button
          onClick={() => {
            setErrorMessage(null);
            setSuccessMessage(null);
            if (isFormOpen) {
              handleResetForm();
            } else {
              setIsFormOpen(true);
            }
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-orange-600 hover:bg-orange-700 active:bg-orange-800 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
        >
          {isFormOpen ? <X size={15} /> : <Plus size={15} />}
          <span>{isFormOpen ? 'Cancel' : 'Upload New Banner'}</span>
        </button>
      </div>

      {/* Informational Message about Max 5 Active Banners */}
      {isAtCapacity && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3 text-amber-800 text-xs">
          <Info size={16} className="text-amber-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Maximum 5 active banners allowed.</span> The oldest active banner will be automatically deactivated when a new active banner is published.
          </div>
        </div>
      )}

      {/* Notifications */}
      {successMessage && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-3 text-emerald-800 text-xs">
          <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
          <div className="font-semibold">{successMessage}</div>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-3 text-rose-800 text-xs">
          <AlertCircle size={16} className="text-rose-600 shrink-0 mt-0.5" />
          <div className="font-semibold">{errorMessage}</div>
        </div>
      )}

      {/* Upload / Edit Banner Drawer / Form */}
      {isFormOpen && (
        <div className="bg-white rounded-2xl border border-orange-200 p-6 shadow-sm space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                {editingBanner ? 'Edit & Replace Hero Banner' : 'Upload Hero Background Banner'}
              </h3>
              <p className="text-xs text-slate-500">
                {editingBanner
                  ? `Editing: ${editingBanner.title} — update media assets, overlay copy, display order, or destination URL.`
                  : 'Choose Image Banner or Video Banner. Recommended desktop landscape 16:9 / 21:9; mobile portrait 3:4 or 9:16.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetForm}
              className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Media Type Selector */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                Media Type <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
                <button
                  type="button"
                  onClick={() => setMediaType('image')}
                  className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                    mediaType === 'image'
                      ? 'bg-orange-50 border-orange-500 ring-1 ring-orange-500'
                      : 'bg-slate-50 border-slate-200 hover:bg-white'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      mediaType === 'image' ? 'bg-orange-600 text-white' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    <ImageIcon size={18} />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">Image Banner</div>
                    <div className="text-[11px] text-slate-500">JPG, PNG, or WebP up to {formatMb(uploadLimits.imageMaxBytes)}</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setMediaType('video')}
                  className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                    mediaType === 'video'
                      ? 'bg-orange-50 border-orange-500 ring-1 ring-orange-500'
                      : 'bg-slate-50 border-slate-200 hover:bg-white'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      mediaType === 'video' ? 'bg-orange-600 text-white' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    <Film size={18} />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">Video Banner</div>
                    <div className="text-[11px] text-slate-500">MP4 / WebM with poster fallback</div>
                  </div>
                </button>
              </div>
            </div>

            {/* Title & Destination URL */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Banner Title / Internal Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Christmas & New Year Campaign"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Destination Link URL
                </label>
                <input
                  type="text"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="e.g. /deals or /category/electronics or https://..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Leave blank if the banner has no click destination link.
                </span>
              </div>
            </div>

            {/* CONDITIONAL MEDIA UPLOADS */}
            {mediaType === 'image' ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-3 border-t border-slate-100">
                {/* DESKTOP IMAGE CARD */}
                <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center">
                        <Monitor size={15} />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
                          Desktop Image Upload {editingBanner ? '(Optional to replace)' : <span className="text-rose-500">*</span>}
                        </label>
                        <span className="text-[11px] text-slate-500">
                          Recommended: 1920 × 700–800 px (16:9 or 21:9)
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setUseUrlInput(false)}
                        className={`px-2 py-0.5 rounded-md font-semibold transition-colors cursor-pointer ${
                          !useUrlInput ? 'bg-orange-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
                        }`}
                      >
                        File
                      </button>
                      <button
                        type="button"
                        onClick={() => setUseUrlInput(true)}
                        className={`px-2 py-0.5 rounded-md font-semibold transition-colors cursor-pointer ${
                          useUrlInput ? 'bg-orange-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
                        }`}
                      >
                        URL
                      </button>
                    </div>
                  </div>

                  {!useUrlInput ? (
                    <div className="space-y-3">
                      <div
                        onClick={() => fileInputRef.current?.click()}
                        className="border-2 border-dashed border-slate-300 hover:border-orange-500 bg-white hover:bg-orange-50/20 rounded-xl p-5 text-center cursor-pointer transition-colors"
                      >
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                          onChange={handleFileChange}
                          className="hidden"
                        />
                        <div className="flex flex-col items-center gap-1.5">
                          <UploadCloud size={20} className="text-orange-600" />
                          <div className="text-xs font-bold text-slate-800 truncate max-w-xs">
                            {selectedFile
                              ? selectedFile.name
                              : editingBanner
                              ? 'Click to replace desktop image file'
                              : 'Click to upload desktop image file'}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            WebP, PNG, JPG up to {formatMb(uploadLimits.imageMaxBytes)}
                          </div>
                        </div>
                      </div>

                      {filePreview && (
                        <div className="relative w-full h-36 rounded-xl overflow-hidden border border-slate-200 shadow-2xs bg-slate-950">
                          <Image src={filePreview} alt="Desktop Banner Preview" fill unoptimized className="object-contain" />
                          <div className="absolute bottom-2 left-2 px-2 py-0.5 bg-slate-900/85 text-white text-[10px] font-bold rounded-md flex items-center gap-1">
                            <Monitor size={10} />
                            <span>{selectedFile ? 'New Desktop Image' : 'Current Desktop Image'}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <input
                        type="url"
                        value={imageUrlInput}
                        onChange={(e) => setImageUrlInput(e.target.value)}
                        placeholder="https://..."
                        className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                      {imageUrlInput && (
                        <div className="relative w-full h-36 rounded-xl overflow-hidden border border-slate-200 bg-slate-950">
                          <Image
                            src={imageUrlInput}
                            alt="Desktop URL Preview"
                            fill
                            unoptimized
                            className="object-contain"
                            onError={() => setErrorMessage('Failed to load desktop image preview from this URL')}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* MOBILE IMAGE CARD (OPTIONAL) */}
                <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center">
                        <Smartphone size={15} />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
                            Mobile Image Upload
                          </label>
                          <span className="text-[10px] font-bold px-1.5 bg-slate-200 text-slate-600 rounded">
                            Optional
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500">Recommended: ~750 × 1000 px (Portrait)</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setUseMobileUrlInput(false)}
                        className={`px-2 py-0.5 rounded-md font-semibold transition-colors cursor-pointer ${
                          !useMobileUrlInput ? 'bg-orange-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
                        }`}
                      >
                        File
                      </button>
                      <button
                        type="button"
                        onClick={() => setUseMobileUrlInput(true)}
                        className={`px-2 py-0.5 rounded-md font-semibold transition-colors cursor-pointer ${
                          useMobileUrlInput ? 'bg-orange-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
                        }`}
                      >
                        URL
                      </button>
                    </div>
                  </div>

                  {!useMobileUrlInput ? (
                    <div className="space-y-3">
                      <div
                        onClick={() => mobileFileInputRef.current?.click()}
                        className="border-2 border-dashed border-slate-300 hover:border-orange-500 bg-white hover:bg-orange-50/20 rounded-xl p-5 text-center cursor-pointer transition-colors"
                      >
                        <input
                          ref={mobileFileInputRef}
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                          onChange={handleMobileFileChange}
                          className="hidden"
                        />
                        <div className="flex flex-col items-center gap-1.5">
                          <UploadCloud size={20} className="text-orange-600" />
                          <div className="text-xs font-bold text-slate-800 truncate max-w-xs">
                            {selectedMobileFile
                              ? selectedMobileFile.name
                              : mobileFilePreview && !removeMobileImage
                              ? 'Click to replace mobile image file'
                              : 'Click to upload portrait mobile banner'}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            WebP, PNG, JPG up to {formatMb(uploadLimits.imageMaxBytes)}
                          </div>
                        </div>
                      </div>

                      {mobileFilePreview && !removeMobileImage && (
                        <div className="flex items-center gap-4 p-3 bg-white border border-slate-200 rounded-xl">
                          <div className="relative w-20 h-28 rounded-lg overflow-hidden border border-slate-200 bg-slate-950 shrink-0">
                            <Image src={mobileFilePreview} alt="Mobile Banner Preview" fill unoptimized className="object-contain" />
                          </div>
                          <div className="flex-1 space-y-1.5 min-w-0">
                            <span className="text-xs font-bold text-slate-800 block">Active Mobile Image</span>
                            <p className="text-[11px] text-slate-500 truncate">{selectedMobileFile ? selectedMobileFile.name : mobileFilePreview}</p>
                            <button
                              type="button"
                              onClick={handleRemoveMobileImage}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 cursor-pointer"
                            >
                              <Trash2 size={11} />
                              <span>Remove Mobile Image</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <input
                        type="url"
                        value={mobileImageUrlInput}
                        onChange={(e) => {
                          setMobileImageUrlInput(e.target.value);
                          setRemoveMobileImage(false);
                        }}
                        placeholder="https://... (portrait mobile)"
                        className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                      {mobileImageUrlInput && !removeMobileImage && (
                        <div className="flex items-center gap-4 p-3 bg-white border border-slate-200 rounded-xl">
                          <div className="relative w-20 h-28 rounded-lg overflow-hidden border border-slate-200 bg-slate-950 shrink-0">
                            <Image src={mobileImageUrlInput} alt="Mobile URL Preview" fill unoptimized className="object-contain" />
                          </div>
                          <button
                            type="button"
                            onClick={handleRemoveMobileImage}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 cursor-pointer"
                          >
                            <Trash2 size={11} />
                            <span>Remove Mobile URL</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* VIDEO BANNER FIELDS */
              <div className="space-y-6 pt-3 border-t border-slate-100">
                {!blobConfigured && (
                  <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2.5 text-xs text-amber-800">
                    <Info size={16} className="text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold">Vercel Blob token not configured locally:</span> Direct MP4/WebM file uploads require{' '}
                      <code className="bg-amber-100 px-1 rounded">BLOB_READ_WRITE_TOKEN</code> so videos never bloat MongoDB or fail 4.5 MB serverless limits. You can test with an HTTPS MP4/WebM URL below, or configure Blob storage in Vercel for direct browser uploads.
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* DESKTOP VIDEO UPLOAD */}
                  <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center">
                          <Monitor size={15} />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
                            Desktop Video Upload {editingBanner?.desktopVideoUrl ? '(Optional to replace)' : <span className="text-rose-500">*</span>}
                          </label>
                          <span className="text-[11px] text-slate-500">
                            MP4 or WebM up to {formatMb(uploadLimits.desktopVideoMaxBytes)} (1920 × 720–1080)
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setUseDesktopVideoUrlInput(false)}
                          className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
                            !useDesktopVideoUrlInput ? 'bg-orange-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
                          }`}
                        >
                          File
                        </button>
                        <button
                          type="button"
                          onClick={() => setUseDesktopVideoUrlInput(true)}
                          className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
                            useDesktopVideoUrlInput ? 'bg-orange-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
                          }`}
                        >
                          URL
                        </button>
                      </div>
                    </div>

                    {!useDesktopVideoUrlInput ? (
                      <div
                        onClick={() => desktopVideoInputRef.current?.click()}
                        className="border-2 border-dashed border-slate-300 hover:border-orange-500 bg-white hover:bg-orange-50/20 rounded-xl p-5 text-center cursor-pointer transition-colors"
                      >
                        <input
                          ref={desktopVideoInputRef}
                          type="file"
                          accept=".mp4,.webm,video/mp4,video/webm"
                          onChange={handleDesktopVideoChange}
                          className="hidden"
                        />
                        <div className="flex flex-col items-center gap-1.5">
                          <Film size={20} className="text-orange-600" />
                          <div className="text-xs font-bold text-slate-800 truncate max-w-xs">
                            {selectedDesktopVideoFile
                              ? selectedDesktopVideoFile.name
                              : editingBanner?.desktopVideoUrl
                              ? 'Click to replace desktop MP4/WebM video'
                              : 'Click to upload desktop MP4/WebM video'}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Direct client upload to Vercel Blob (max {formatMb(uploadLimits.desktopVideoMaxBytes)})
                          </div>
                        </div>
                      </div>
                    ) : (
                      <input
                        type="url"
                        value={desktopVideoUrlInput}
                        onChange={(e) => {
                          setDesktopVideoUrlInput(e.target.value);
                          setDesktopVideoPreview(e.target.value);
                        }}
                        placeholder="https://cdn.example.com/hero-christmas.mp4"
                        className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    )}

                    {(desktopVideoPreview || desktopVideoUrlInput) && (
                      <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950">
                        <video
                          key={useDesktopVideoUrlInput ? desktopVideoUrlInput : desktopVideoPreview}
                          src={useDesktopVideoUrlInput ? desktopVideoUrlInput : desktopVideoPreview}
                          controls
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-40 object-contain"
                        />
                      </div>
                    )}
                  </div>

                  {/* MOBILE VIDEO UPLOAD (OPTIONAL) */}
                  <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center">
                          <Smartphone size={15} />
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
                              Mobile Video Upload
                            </label>
                            <span className="text-[10px] font-bold px-1.5 bg-slate-200 text-slate-600 rounded">
                              Optional
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-500">
                            MP4 or WebM up to {formatMb(uploadLimits.mobileVideoMaxBytes)} (Falls back to desktop video)
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setUseMobileVideoUrlInput(false)}
                          className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
                            !useMobileVideoUrlInput ? 'bg-orange-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
                          }`}
                        >
                          File
                        </button>
                        <button
                          type="button"
                          onClick={() => setUseMobileVideoUrlInput(true)}
                          className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
                            useMobileVideoUrlInput ? 'bg-orange-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
                          }`}
                        >
                          URL
                        </button>
                      </div>
                    </div>

                    {!useMobileVideoUrlInput ? (
                      <div
                        onClick={() => mobileVideoInputRef.current?.click()}
                        className="border-2 border-dashed border-slate-300 hover:border-orange-500 bg-white hover:bg-orange-50/20 rounded-xl p-5 text-center cursor-pointer transition-colors"
                      >
                        <input
                          ref={mobileVideoInputRef}
                          type="file"
                          accept=".mp4,.webm,video/mp4,video/webm"
                          onChange={handleMobileVideoChange}
                          className="hidden"
                        />
                        <div className="flex flex-col items-center gap-1.5">
                          <Film size={20} className="text-orange-600" />
                          <div className="text-xs font-bold text-slate-800 truncate max-w-xs">
                            {selectedMobileVideoFile
                              ? selectedMobileVideoFile.name
                              : mobileVideoPreview && !removeMobileVideo
                              ? 'Click to replace mobile MP4/WebM video'
                              : 'Click to upload portrait mobile video'}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Max {formatMb(uploadLimits.mobileVideoMaxBytes)}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <input
                        type="url"
                        value={mobileVideoUrlInput}
                        onChange={(e) => {
                          setMobileVideoUrlInput(e.target.value);
                          setMobileVideoPreview(e.target.value);
                          setRemoveMobileVideo(false);
                        }}
                        placeholder="https://cdn.example.com/hero-christmas-mobile.mp4"
                        className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    )}

                    {(mobileVideoPreview || mobileVideoUrlInput) && !removeMobileVideo && (
                      <div className="space-y-2">
                        <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950">
                          <video
                            key={useMobileVideoUrlInput ? mobileVideoUrlInput : mobileVideoPreview}
                            src={useMobileVideoUrlInput ? mobileVideoUrlInput : mobileVideoPreview}
                            controls
                            muted
                            playsInline
                            preload="metadata"
                            className="w-full h-36 object-contain"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleRemoveMobileVideo}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 cursor-pointer"
                        >
                          <Trash2 size={11} />
                          <span>Remove Mobile Video (Use Desktop Fallback)</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* POSTER / FALLBACK IMAGES FOR VIDEO BANNER */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* DESKTOP POSTER */}
                  <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
                          Desktop Poster / Fallback Image
                        </label>
                        <span className="text-[11px] text-slate-500">
                          Shown while video loads, on reduced-motion, or if playback fails.
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setUseDesktopPosterUrlInput(false)}
                          className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
                            !useDesktopPosterUrlInput ? 'bg-orange-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
                          }`}
                        >
                          File
                        </button>
                        <button
                          type="button"
                          onClick={() => setUseDesktopPosterUrlInput(true)}
                          className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
                            useDesktopPosterUrlInput ? 'bg-orange-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
                          }`}
                        >
                          URL
                        </button>
                      </div>
                    </div>

                    {!useDesktopPosterUrlInput ? (
                      <div
                        onClick={() => desktopPosterInputRef.current?.click()}
                        className="border-2 border-dashed border-slate-300 hover:border-orange-500 bg-white rounded-xl p-4 text-center cursor-pointer"
                      >
                        <input
                          ref={desktopPosterInputRef}
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                          onChange={handleDesktopPosterChange}
                          className="hidden"
                        />
                        <div className="text-xs font-bold text-slate-700 truncate">
                          {selectedDesktopPosterFile ? selectedDesktopPosterFile.name : 'Upload desktop poster (JPG, PNG, WebP)'}
                        </div>
                      </div>
                    ) : (
                      <input
                        type="url"
                        value={desktopPosterUrlInput}
                        onChange={(e) => {
                          setDesktopPosterUrlInput(e.target.value);
                          setRemoveDesktopPoster(false);
                        }}
                        placeholder="https://... poster image URL"
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900"
                      />
                    )}

                    {(desktopPosterPreview || desktopPosterUrlInput) && !removeDesktopPoster && (
                      <div className="flex items-center gap-3 p-2.5 bg-white border border-slate-200 rounded-xl">
                        <div className="relative w-24 h-14 rounded-lg overflow-hidden bg-slate-950 shrink-0">
                          <Image
                            src={useDesktopPosterUrlInput ? desktopPosterUrlInput : desktopPosterPreview}
                            alt="Desktop Poster Preview"
                            fill
                            unoptimized
                            className="object-contain"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleRemoveDesktopPoster}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 cursor-pointer"
                        >
                          <Trash2 size={11} />
                          <span>Remove Poster</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* MOBILE POSTER */}
                  <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
                          Mobile Poster / Fallback Image
                        </label>
                        <span className="text-[11px] text-slate-500">
                          Optional portrait fallback image for mobile screens.
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setUseMobilePosterUrlInput(false)}
                          className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
                            !useMobilePosterUrlInput ? 'bg-orange-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
                          }`}
                        >
                          File
                        </button>
                        <button
                          type="button"
                          onClick={() => setUseMobilePosterUrlInput(true)}
                          className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
                            useMobilePosterUrlInput ? 'bg-orange-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
                          }`}
                        >
                          URL
                        </button>
                      </div>
                    </div>

                    {!useMobilePosterUrlInput ? (
                      <div
                        onClick={() => mobilePosterInputRef.current?.click()}
                        className="border-2 border-dashed border-slate-300 hover:border-orange-500 bg-white rounded-xl p-4 text-center cursor-pointer"
                      >
                        <input
                          ref={mobilePosterInputRef}
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                          onChange={handleMobilePosterChange}
                          className="hidden"
                        />
                        <div className="text-xs font-bold text-slate-700 truncate">
                          {selectedMobilePosterFile ? selectedMobilePosterFile.name : 'Upload mobile poster (JPG, PNG, WebP)'}
                        </div>
                      </div>
                    ) : (
                      <input
                        type="url"
                        value={mobilePosterUrlInput}
                        onChange={(e) => {
                          setMobilePosterUrlInput(e.target.value);
                          setRemoveMobilePoster(false);
                        }}
                        placeholder="https://... portrait poster image URL"
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900"
                      />
                    )}

                    {(mobilePosterPreview || mobilePosterUrlInput) && !removeMobilePoster && (
                      <div className="flex items-center gap-3 p-2.5 bg-white border border-slate-200 rounded-xl">
                        <div className="relative w-14 h-20 rounded-lg overflow-hidden bg-slate-950 shrink-0">
                          <Image
                            src={useMobilePosterUrlInput ? mobilePosterUrlInput : mobilePosterPreview}
                            alt="Mobile Poster Preview"
                            fill
                            unoptimized
                            className="object-contain"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleRemoveMobilePoster}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 cursor-pointer"
                        >
                          <Trash2 size={11} />
                          <span>Remove Poster</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Max Video Slide Duration */}
                <div className="max-w-xs">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Max Video Slide Duration (Seconds)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={120}
                    value={maxVideoDurationSeconds}
                    onChange={(e) => setMaxVideoDurationSeconds(Math.min(120, Math.max(5, parseInt(e.target.value, 10) || 30)))}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900"
                  />
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    Carousel advances when video finishes or after this fallback limit (5–120s).
                  </span>
                </div>
              </div>
            )}

            {/* OPTIONAL DYNAMIC OVERLAY & CTA CONFIGURATION */}
            <div className="border-t border-slate-100 pt-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
                    <Sparkles size={15} />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                      Optional Text &amp; CTA Overlay Content
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Keep hidden if your uploaded image or video already contains headings and promotional text.
                    </p>
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
                  <input
                    type="checkbox"
                    checked={overlayEnabled}
                    onChange={(e) => setOverlayEnabled(e.target.checked)}
                    className="w-4 h-4 text-orange-600 rounded-sm focus:ring-orange-500"
                  />
                  <span>{overlayEnabled ? 'Overlay Enabled' : 'Overlay Hidden'}</span>
                </label>
              </div>

              {overlayEnabled && (
                <div className="bg-slate-50/80 border border-slate-200 rounded-2xl p-5 space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Small Promotional Heading
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={overlaySubheading}
                        onChange={(e) => setOverlaySubheading(e.target.value)}
                        placeholder="e.g. Festive Collection • Limited Time"
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Discount Text (Optional, Verified Offers Only)
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        value={discountText}
                        onChange={(e) => setDiscountText(e.target.value)}
                        placeholder="e.g. Up to 50% Off on Partner Stores"
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Main Heading
                    </label>
                    <input
                      type="text"
                      maxLength={140}
                      value={overlayHeading}
                      onChange={(e) => setOverlayHeading(e.target.value)}
                      placeholder="e.g. Christmas & New Year Curated Deals"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Short Description
                    </label>
                    <textarea
                      rows={2}
                      maxLength={240}
                      value={overlayDescription}
                      onChange={(e) => setOverlayDescription(e.target.value)}
                      placeholder="Brief campaign summary shown beneath the main heading..."
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                        CTA Button Text
                      </label>
                      <input
                        type="text"
                        maxLength={40}
                        value={ctaText}
                        onChange={(e) => setCtaText(e.target.value)}
                        placeholder="e.g. Explore Deals"
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                        CTA Button URL
                      </label>
                      <input
                        type="text"
                        value={ctaUrl}
                        onChange={(e) => setCtaUrl(e.target.value)}
                        placeholder="e.g. /deals (defaults to banner link)"
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Text Alignment
                      </label>
                      <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1">
                        {([
                          { value: 'left', icon: AlignLeft, label: 'Left' },
                          { value: 'center', icon: AlignCenter, label: 'Center' },
                          { value: 'right', icon: AlignRight, label: 'Right' },
                        ] as const).map(({ value, icon: Icon, label }) => (
                          <button
                            key={value}
                            type="button"
                            onClick={() => setTextAlignment(value)}
                            className={`flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                              textAlignment === value ? 'bg-orange-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            <Icon size={12} />
                            <span>{label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Overlay Text Color
                      </label>
                      <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5">
                        <input
                          type="color"
                          value={textColor}
                          onChange={(e) => setTextColor(e.target.value)}
                          className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent p-0"
                          aria-label="Overlay text color picker"
                        />
                        <input
                          type="text"
                          value={textColor}
                          onChange={(e) => setTextColor(e.target.value)}
                          className="w-full text-xs font-mono text-slate-800 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Display Order & Active Toggle */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-1 border-t border-slate-100">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                  <ArrowUpDown size={12} />
                  <span>Display Priority Order</span>
                </label>
                <input
                  type="number"
                  min="0"
                  value={displayOrder}
                  onChange={(e) => setDisplayOrder(parseInt(e.target.value, 10) || 0)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Lower numbers display first (e.g. 0, 1, 2).
                </span>
              </div>

              <div className="flex items-center gap-3 pt-6">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="w-4 h-4 text-orange-600 rounded-sm focus:ring-orange-500"
                  />
                  <span>Publish as Active Banner</span>
                </label>
              </div>
            </div>

            {/* Upload Progress Indicator */}
            {uploadProgress && (
              <div className="bg-orange-50 border border-orange-200 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-orange-900">
                  <span>{uploadProgress.label}</span>
                  <span>{uploadProgress.percent}%</span>
                </div>
                <div className="w-full h-2 bg-orange-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-orange-600 transition-all duration-200"
                    style={{ width: `${uploadProgress.percent}%` }}
                  />
                </div>
              </div>
            )}

            {/* Form Actions */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={handleResetForm}
                disabled={actionLoading}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionLoading}
                className="inline-flex items-center gap-2 px-5 py-2 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
              >
                {actionLoading ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : editingBanner ? (
                  <>
                    <RefreshCw size={14} />
                    <span>Update Banner</span>
                  </>
                ) : (
                  <>
                    <UploadCloud size={14} />
                    <span>Upload &amp; Activate Banner</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Banners List */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-slate-900 text-sm">Configured Hero Banners</h3>
            <span className="text-xs bg-slate-100 text-slate-600 px-2.5 py-0.5 rounded-full font-semibold">
              {banners.length}
            </span>
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
            <Loader2 size={24} className="animate-spin text-orange-600" />
            <span className="text-xs font-medium">Loading hero banners...</span>
          </div>
        ) : banners.length === 0 ? (
          <div className="p-12 text-center text-slate-500 space-y-3">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <ImageIcon size={22} />
            </div>
            <div className="text-sm font-bold text-slate-800">No Hero Banners Found</div>
            <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
              When no banners exist, the homepage displays the default clean background design. Upload an image or MP4/WebM video banner to activate the hero carousel.
            </p>
            <button
              onClick={() => setIsFormOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              <Plus size={14} />
              <span>Upload First Banner</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {banners.map((banner) => {
              const isVideo = banner.mediaType === 'video';
              const desktopPoster = banner.desktopPosterUrl || banner.imageUrl;
              const mobilePoster = banner.mobilePosterUrl || banner.mobileImageUrl;
              const hasMobileConfigured = isVideo
                ? Boolean(banner.mobileVideoUrl)
                : Boolean(banner.mobileImageUrl);

              const formattedDate = banner.createdAt
                ? new Date(banner.createdAt).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })
                : 'N/A';

              return (
                <div
                  key={banner._id}
                  className="p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-5 hover:bg-slate-50/70 transition-colors"
                >
                  {/* Left: Thumbnail & Details */}
                  <div className="flex items-start sm:items-center gap-4 min-w-0">
                    <div className="flex items-center gap-2 shrink-0">
                      {/* Desktop Thumbnail */}
                      <div className="relative w-28 h-18 sm:w-36 sm:h-20 rounded-xl overflow-hidden border border-slate-200 bg-slate-950 shadow-2xs flex items-center justify-center">
                        {isVideo ? (
                          <>
                            {desktopPoster ? (
                              <Image
                                src={desktopPoster}
                                alt={`${banner.title} (Desktop Poster)`}
                                fill
                                unoptimized
                                className="object-contain opacity-85"
                              />
                            ) : (
                              <Film size={22} className="text-slate-500" />
                            )}
                            <button
                              type="button"
                              onClick={() => setPreviewModalBanner(banner)}
                              className="absolute inset-0 flex items-center justify-center bg-slate-900/35 hover:bg-slate-900/55 transition-colors cursor-pointer"
                              aria-label={`Preview video for ${banner.title}`}
                            >
                              <span className="w-8 h-8 rounded-full bg-orange-600 text-white flex items-center justify-center shadow-md">
                                <Play size={14} className="ml-0.5 fill-white" />
                              </span>
                            </button>
                          </>
                        ) : (
                          <Image
                            src={banner.imageUrl}
                            alt={`${banner.title} (Desktop)`}
                            fill
                            unoptimized
                            className="object-contain"
                          />
                        )}
                        <div className="absolute top-1 left-1 px-1.5 py-0.5 bg-slate-900/85 text-[9px] font-bold text-white rounded flex items-center gap-1 pointer-events-none">
                          <Monitor size={9} />
                          <span>Desktop</span>
                        </div>
                      </div>

                      {/* Mobile Thumbnail or Fallback Indicator */}
                      <div className="relative w-14 h-18 sm:w-16 sm:h-20 rounded-xl overflow-hidden border border-slate-200 bg-slate-950 shadow-2xs flex items-center justify-center">
                        {isVideo ? (
                          hasMobileConfigured ? (
                            <>
                              {mobilePoster ? (
                                <Image
                                  src={mobilePoster}
                                  alt={`${banner.title} (Mobile Poster)`}
                                  fill
                                  unoptimized
                                  className="object-contain opacity-85"
                                />
                              ) : (
                                <Film size={16} className="text-orange-400" />
                              )}
                              <div className="absolute top-1 left-1 px-1 py-0.5 bg-orange-600/90 text-[8px] font-bold text-white rounded flex items-center gap-0.5">
                                <Smartphone size={8} />
                                <span>Video</span>
                              </div>
                            </>
                          ) : (
                            <div className="p-1 text-center flex flex-col items-center justify-center gap-0.5 text-slate-400">
                              <Smartphone size={12} className="text-slate-500" />
                              <span className="text-[8px] font-bold uppercase tracking-tight text-slate-400 text-center leading-none">
                                Fallback
                              </span>
                            </div>
                          )
                        ) : banner.mobileImageUrl ? (
                          <>
                            <Image
                              src={banner.mobileImageUrl}
                              alt={`${banner.title} (Mobile)`}
                              fill
                              unoptimized
                              className="object-contain"
                            />
                            <div className="absolute top-1 left-1 px-1 py-0.5 bg-orange-600/90 text-[8px] font-bold text-white rounded flex items-center gap-0.5">
                              <Smartphone size={8} />
                              <span>Mobile</span>
                            </div>
                          </>
                        ) : (
                          <div className="p-1 text-center flex flex-col items-center justify-center gap-0.5 text-slate-400">
                            <Smartphone size={12} className="text-slate-500" />
                            <span className="text-[8px] font-bold uppercase tracking-tight text-slate-400 text-center leading-none">
                              Fallback
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Meta */}
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-bold text-slate-900 truncate">{banner.title}</h4>

                        {/* Media Type Badge */}
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                            isVideo
                              ? 'bg-sky-100 text-sky-800 border border-sky-200'
                              : 'bg-slate-100 text-slate-700 border border-slate-200'
                          }`}
                        >
                          {isVideo ? <Film size={10} /> : <ImageIcon size={10} />}
                          <span>{isVideo ? 'VIDEO' : 'IMAGE'}</span>
                        </span>

                        {/* Active Badge */}
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                            banner.isActive
                              ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}
                        >
                          {banner.isActive ? (
                            <>
                              <CheckCircle2 size={10} />
                              <span>Active</span>
                            </>
                          ) : (
                            <>
                              <XCircle size={10} />
                              <span>Inactive</span>
                            </>
                          )}
                        </span>

                        {hasMobileConfigured ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 bg-orange-50 text-orange-700 border border-orange-200 rounded-full">
                            <Smartphone size={10} />
                            <span>{isVideo ? 'Mobile Video Configured' : 'Mobile Image Configured'}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 bg-slate-100 text-slate-500 rounded-full">
                            <Monitor size={10} />
                            <span>Mobile: Desktop Fallback</span>
                          </span>
                        )}

                        {banner.overlayEnabled && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-full">
                            <Sparkles size={10} />
                            <span>Overlay</span>
                          </span>
                        )}
                      </div>

                      {banner.linkUrl ? (
                        <div className="flex items-center gap-1 text-xs text-orange-600 font-medium truncate">
                          <ExternalLink size={11} className="shrink-0" />
                          <span className="truncate">{banner.linkUrl}</span>
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-400">No destination link</div>
                      )}

                      <div className="flex items-center gap-3 text-[11px] text-slate-400">
                        <span className="flex items-center gap-1">
                          <Clock size={11} />
                          <span>Created: {formattedDate}</span>
                        </span>
                        <span>•</span>
                        <span className="font-semibold text-slate-600">Order: {banner.displayOrder}</span>
                        {isVideo && (
                          <>
                            <span>•</span>
                            <span className="text-slate-500">Max: {banner.maxVideoDurationSeconds ?? 30}s</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex items-center gap-2 self-end md:self-center shrink-0">
                    {isVideo && (
                      <button
                        type="button"
                        onClick={() => setPreviewModalBanner(banner)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 transition-colors cursor-pointer"
                      >
                        <Play size={12} />
                        <span>Preview</span>
                      </button>
                    )}

                    <button
                      onClick={() => handleStartEdit(banner)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer"
                      title="Edit banner details or replace media"
                    >
                      <Edit2 size={12} />
                      <span>Edit / Replace</span>
                    </button>

                    <button
                      onClick={() => handleToggleStatus(banner)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        banner.isActive
                          ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      }`}
                    >
                      <Power size={12} />
                      <span>{banner.isActive ? 'Disable' : 'Enable'}</span>
                    </button>

                    <button
                      onClick={() => handleDelete(banner)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 transition-colors cursor-pointer"
                    >
                      <Trash2 size={12} />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* On-Demand Video Preview Modal */}
      {previewModalBanner && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewModalBanner(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <Film size={16} className="text-orange-600 shrink-0" />
                <h4 className="font-bold text-slate-900 text-sm truncate">
                  {previewModalBanner.title}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setPreviewModalBanner(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                aria-label="Close video preview"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-5 space-y-4 bg-slate-950">
              <video
                src={previewModalBanner.desktopVideoUrl}
                poster={previewModalBanner.desktopPosterUrl || previewModalBanner.imageUrl || undefined}
                controls
                muted
                playsInline
                className="w-full max-h-[60vh] rounded-xl bg-black object-contain"
              />
              {previewModalBanner.mobileVideoUrl && (
                <div className="pt-2 border-t border-slate-800 space-y-1.5">
                  <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Smartphone size={12} />
                    <span>Mobile Video Asset</span>
                  </span>
                  <video
                    src={previewModalBanner.mobileVideoUrl}
                    poster={previewModalBanner.mobilePosterUrl || previewModalBanner.mobileImageUrl || undefined}
                    controls
                    muted
                    playsInline
                    className="h-44 rounded-xl bg-black object-contain"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
