import type { ImageSourcePropType } from 'react-native';

/**
 * The blog's posts, newest first.
 *
 * TODO before release: these are the UI kit's sample posts and photos (they name brands eco
 * may not sell). Replace them with eco's own; a post added here appears in the app by itself.
 */
export type BlogPost = {
  slug: string;
  title: string;
  excerpt: string;
  /** YYYY-MM-DD. */
  date: string;
  tags: string[];
  /** 3:4 photo for the list. */
  thumb: ImageSourcePropType;
  /** Wide photo for the grid card and the top of the post. `focus` says which part to keep when it is cropped. */
  cover: ImageSourcePropType;
  focus?: 'top' | 'center' | 'bottom';
  intro: string;
  /** Swipeable photos in the middle of the post. */
  photos: ImageSourcePropType[];
  /** `link` is a phrase in the text that opens a search in the shop. */
  outro: { before: string; link: string; search: string; after: string };
};

const EXCERPT = 'The excitement of fall fashion is here and I’m already loving some of the trend forecasts';
const INTRO =
  'You guys know how much I love mixing high and low-end – it’s the best way to get the most bang for your buck while still elevating your wardrobe. The same goes for handbags! And honestly they are probably the best pieces to mix and match. I truly think the key to completing a look is with a great bag and I found so many this year that I wanted to share a round-up of my most worn handbags.';
const OUTRO = {
  before: 'I found this ',
  link: 'Saint Laurent canvas handbag',
  search: 'handbag',
  after:
    ' this summer and immediately fell in love. The neutral fabrics are so beautiful and I like how this handbag can also carry into fall. The mini Fendi bucket bag with the sheer fabric is so fun and such a statement bag. Also this DeMellier off white bag is so cute to carry to a dinner with you or going out, it’s small but not too small to fit your phone and keys still.',
};

const FLOWERS = require('@/assets/images/editorial/blog-flowers.jpg');
const VEST = require('@/assets/images/editorial/blog-vest.jpg');
const BAG = require('@/assets/images/editorial/blog-bag.jpg');
const CARDIGAN = require('@/assets/images/editorial/blog-cardigan.jpg');
const COATS = require('@/assets/images/editorial/blog-coats.jpg');
const CHECK = require('@/assets/images/editorial/blog-check.jpg');
const GILET = require('@/assets/images/editorial/blog-gilet.jpg');
const HANDBAG = require('@/assets/images/editorial/post-handbag.jpg');

const sample = { excerpt: EXCERPT, intro: INTRO, outro: OUTRO };

export const BLOG_POSTS: BlogPost[] = [
  { ...sample, slug: 'biggest-fall-trends', title: '2021 Style guide: the biggest fall trends', date: '2021-11-05', tags: ['Fashion', 'Tips'], thumb: VEST, cover: FLOWERS, photos: [HANDBAG, BAG, VEST] },
  { ...sample, slug: 'pairs-of-denim', title: '3 pairs of denim you won’t believe', date: '2021-11-04', tags: ['Fashion', 'Promo'], thumb: BAG, cover: BAG, photos: [HANDBAG, COATS, BAG] },
  { ...sample, slug: 'fall-looks', title: '5 fall looks I’m loving', date: '2021-11-01', tags: ['Fashion', 'Lookbook'], thumb: CARDIGAN, cover: CARDIGAN, photos: [HANDBAG, CARDIGAN, CHECK] },
  { ...sample, slug: 'fall-boot-trends', title: '5 fall boot trends you need to try', date: '2021-10-25', tags: ['Fashion', 'Tips'], thumb: COATS, cover: COATS, focus: 'bottom', photos: [HANDBAG, COATS, GILET] },
  { ...sample, slug: 'fall-tailoring', title: '2021 Style guide: the biggest fall jackets', date: '2021-10-16', tags: ['Fashion', 'Lookbook'], thumb: CHECK, cover: CHECK, photos: [HANDBAG, CHECK, VEST] },
  { ...sample, slug: 'denim-to-keep', title: '3 pairs of denim you’ll keep', date: '2021-10-10', tags: ['Fashion', 'Sale'], thumb: GILET, cover: GILET, photos: [HANDBAG, GILET, CARDIGAN] },
];

/** The kit's chip order; a chip shows only when a post has that tag. */
export const BLOG_TAGS = ['Fashion', 'Promo', 'Policy', 'Lookbook', 'Sale', 'Tips'].filter((tag) => BLOG_POSTS.some((post) => post.tags.includes(tag)));

const DAY = 86_400_000;

/** "4 days ago" for the past week, else 01/11/2021. */
export function postDate(date: string, now = new Date()): string {
  const [year, month, day] = date.split('-');
  const posted = new Date(Number(year), Number(month) - 1, Number(day));
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((today.getTime() - posted.getTime()) / DAY);
  if (days === 0) return 'Today';
  if (days === 1) return '1 day ago';
  if (days > 1 && days <= 7) return `${days} days ago`;
  return `${day}/${month}/${year}`;
}
