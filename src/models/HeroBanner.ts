import mongoose, { Schema, Document, Model } from 'mongoose';

export type HeroBannerMediaType = 'image' | 'video';
export type HeroBannerTextAlignment = 'left' | 'center' | 'right';

export interface IHeroBanner extends Document {
  title: string;
  mediaType: HeroBannerMediaType;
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
  textAlignment?: HeroBannerTextAlignment;
  textColor?: string;
  isActive: boolean;
  displayOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

const HeroBannerSchema = new Schema<IHeroBanner>(
  {
    title: {
      type: String,
      required: [true, 'Banner title is required'],
      trim: true,
      maxlength: [120, 'Banner title cannot exceed 120 characters'],
    },
    mediaType: {
      type: String,
      enum: ['image', 'video'],
      default: 'image',
      index: true,
    },
    imageUrl: {
      type: String,
      default: '',
      trim: true,
    },
    mobileImageUrl: {
      type: String,
      default: '',
      trim: true,
    },
    desktopVideoUrl: {
      type: String,
      default: '',
      trim: true,
    },
    mobileVideoUrl: {
      type: String,
      default: '',
      trim: true,
    },
    desktopPosterUrl: {
      type: String,
      default: '',
      trim: true,
    },
    mobilePosterUrl: {
      type: String,
      default: '',
      trim: true,
    },
    maxVideoDurationSeconds: {
      type: Number,
      default: 30,
      min: 5,
      max: 120,
    },
    linkUrl: {
      type: String,
      default: '',
      trim: true,
    },
    overlayEnabled: {
      type: Boolean,
      default: false,
    },
    overlaySubheading: {
      type: String,
      default: '',
      trim: true,
      maxlength: [80, 'Overlay subheading cannot exceed 80 characters'],
    },
    overlayHeading: {
      type: String,
      default: '',
      trim: true,
      maxlength: [140, 'Overlay heading cannot exceed 140 characters'],
    },
    discountText: {
      type: String,
      default: '',
      trim: true,
      maxlength: [60, 'Discount text cannot exceed 60 characters'],
    },
    overlayDescription: {
      type: String,
      default: '',
      trim: true,
      maxlength: [240, 'Overlay description cannot exceed 240 characters'],
    },
    ctaText: {
      type: String,
      default: '',
      trim: true,
      maxlength: [40, 'CTA button text cannot exceed 40 characters'],
    },
    ctaUrl: {
      type: String,
      default: '',
      trim: true,
    },
    textAlignment: {
      type: String,
      enum: ['left', 'center', 'right'],
      default: 'left',
    },
    textColor: {
      type: String,
      default: '#ffffff',
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    displayOrder: {
      type: Number,
      default: 0,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index to quickly fetch latest active banners sorted by order and creation
HeroBannerSchema.index({ isActive: 1, displayOrder: 1, createdAt: -1 });

export const HeroBanner: Model<IHeroBanner> =
  (mongoose.models.HeroBanner as Model<IHeroBanner>) ||
  mongoose.model<IHeroBanner>('HeroBanner', HeroBannerSchema);

export default HeroBanner;
