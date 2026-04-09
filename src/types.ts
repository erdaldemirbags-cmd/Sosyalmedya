export interface ScrapedData {
  title: string;
  description: string;
  textContent: string;
}

export interface Topic {
  id: string;
  title: string;
  description: string;
  imageUrl?: string;
  referenceMode?: 'active' | 'passive';
}

export interface Post {
  id: string;
  platform: string;
  format: string;
  variations: {
    id: string;
    text: string;
  }[];
  imageUrl?: string;
}

export type Platform = 'Instagram' | 'Twitter' | 'LinkedIn' | 'Facebook' | 'TikTok';

export const PLATFORMS: Platform[] = ['Instagram', 'Twitter', 'LinkedIn', 'Facebook', 'TikTok'];

export const PLATFORM_FORMATS: Record<Platform, string[]> = {
  'Instagram': ['Post', 'Story', 'Reels'],
  'Twitter': ['Tweet', 'Thread'],
  'LinkedIn': ['Post', 'Article'],
  'Facebook': ['Post', 'Story'],
  'TikTok': ['Video Script']
};

export const FORMAT_ASPECT_RATIOS: Record<string, string> = {
  'Post': '1:1',
  'Story': '9:16',
  'Reels': '9:16',
  'Tweet': '16:9',
  'Thread': '16:9',
  'Article': '16:9',
  'Video Script': '9:16'
};

export const FORMAT_DIMENSIONS: Record<string, string> = {
  'Post': '1080x1080 (1:1)',
  'Story': '1080x1920 (9:16)',
  'Reels': '1080x1920 (9:16)',
  'Tweet': '1200x675 (16:9)',
  'Thread': '1200x675 (16:9)',
  'Article': '1200x627 (1.91:1)',
  'Video Script': '1080x1920 (9:16)'
};
