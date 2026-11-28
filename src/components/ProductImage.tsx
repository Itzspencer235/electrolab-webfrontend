'use client';
import Image, { type ImageLoader, type ImageProps } from 'next/image';
import { blurhashDataUrl } from '@/lib/blurhash';

// Product images live on Cloudinary, which resizes from the URL. Letting it do
// the resizing (instead of Next's optimizer) gives each screen size its own
// small file straight from Cloudinary's CDN. Other hosts go through Next as before.
const CLOUDINARY = /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//;

const cloudinaryLoader: ImageLoader = ({ src, width, quality }) =>
  src.replace('/image/upload/',
    `/image/upload/w_${width},c_limit,q_${quality ?? 'auto'},f_auto/`);

type Props = Omit<ImageProps, 'loader' | 'placeholder' | 'blurDataURL'> & {
  /** From the API: a soft colour blur shown until the image arrives. */
  blurhash?: string | null;
};

/** next/image for product pictures: Cloudinary-sized + blurhash placeholder.
 *  Always pass `sizes` with `fill`, or the browser fetches a full-width file. */
export default function ProductImage({ src, blurhash, ...rest }: Props) {
  const cloud = typeof src === 'string' && CLOUDINARY.test(src);
  const blur  = blurhashDataUrl(blurhash);
  return (
    <Image
      src={src}
      {...rest}
      loader={cloud ? cloudinaryLoader : undefined}
      placeholder={blur ? 'blur' : 'empty'}
      blurDataURL={blur}
    />
  );
}
