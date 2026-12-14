import { getDynamicMediaServerURL } from '../../scripts/utils.js';

/**
 * Dynamic Media Image Block
 *
 * Supports:
 * - Dynamic Media (Scene7)
 * - Dynamic Media with OpenAPI
 * - Rotation, Flip, Crop
 * - Smart Crop breakpoints
 *
 * @param {HTMLElement} block
 */

export default async function decorate(block) {
  const inputs = Array.from(block.children);

  if (inputs.length < 2) {
    console.error(
      'Dynamic Media Image: Missing required fields.'
    );
    return;
  }

  // --------------------------------------------------
  // Read authored values
  // --------------------------------------------------

  const deliveryType =
    inputs[0]?.textContent?.trim();

  const imageRow = inputs[1];

  const rotation =
    inputs[2]?.textContent?.trim() || '';

  const flip =
    inputs[3]?.textContent?.trim() || '';

  const crop =
    inputs[4]?.textContent?.trim() || '';

  const altText =
    inputs[5]?.textContent?.trim() || 'Dynamic Media Image';

  const enableSmartCrop =
    inputs[6]?.textContent?.trim() === 'true';

  const smartCropBreakpoints =
    inputs[7]?.textContent?.trim() || '';

  // --------------------------------------------------
  // Resolve image URL
  // --------------------------------------------------

  function getImageUrl(row) {
    if (!row) return null;

    // Prefer authored asset link
    const assetLink = row.querySelector('a[href]');

    if (assetLink?.href) {
      return assetLink.href;
    }

    // Fallback to picture source
    const source = row.querySelector('picture source[srcset]');

    if (source?.srcset) {
      return source.srcset
        .split(',')[0]
        .trim()
        .split(/\s+/)[0];
    }

    // Fallback to image
    const image = row.querySelector('img[src]');

    if (image?.src) {
      return image.src;
    }

    // Fallback to raw URL text
    const text = row.textContent?.trim();

    if (text?.startsWith('https://')) {
      return text;
    }

    return null;
  }

  const imageUrl = getImageUrl(imageRow);

  if (!imageUrl) {
    console.error(
      'Dynamic Media Image: Image URL not found.'
    );
    return;
  }

  // --------------------------------------------------
  // Dynamic Media (Scene7)
  // --------------------------------------------------

  if (deliveryType === 'dm') {
    const dmServerUrl = await getDynamicMediaServerURL();

    const imageName = new URL(
      imageUrl,
      window.location.origin
    )
      .pathname
      .split('/')
      .pop()
      .split('.')[0];

    const dmUrl =
      dmServerUrl ||
      'https://smartimaging.scene7.com/is/image/DynamicMediaNA/';

    const scene7Url =
      dmUrl.replace(/\/$/, '') + '/' + imageName;

    const img = document.createElement('img');

    img.src = scene7Url;
    img.alt = altText;
    img.loading = 'lazy';

    block.replaceChildren(img);

    // Use Scene7 responsive rendering when available
    if (typeof window.s7responsiveImage === 'function') {
      img.setAttribute('data-src', scene7Url);
      img.src =
        'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

      img.setAttribute('data-mode', 'smartcrop');

      window.s7responsiveImage(img);
    }

    return;
  }

  // --------------------------------------------------
  // Dynamic Media with OpenAPI
  // --------------------------------------------------

  if (deliveryType === 'dm-openapi') {
    let url;

    try {
      url = new URL(imageUrl, window.location.origin);
    } catch (error) {
      console.error(
        'Dynamic Media Image: Invalid OpenAPI URL.',
        error
      );
      return;
    }

    // Preserve existing URL parameters.
    // Only apply transformations explicitly selected by the author.

    if (
      rotation &&
      rotation.toLowerCase() !== 'none'
    ) {
      url.searchParams.set('rotate', rotation);
    }

    if (flip) {
      url.searchParams.set(
        'flip',
        flip.toLowerCase()
      );
    }

    if (crop) {
      url.searchParams.set(
        'crop',
        crop
      );
    }

    // --------------------------------------------------
    // Smart Crop
    // --------------------------------------------------

    const breakpoints = enableSmartCrop &&
      smartCropBreakpoints
      ? smartCropBreakpoints
          .split(',')
          .map((entry) => {
            const [width, cropName] =
              entry.split(':').map((v) => v.trim());

            return {
              minWidth: Number.parseInt(width, 10) || 0,
              cropName,
            };
          })
          .filter((bp) => bp.cropName)
          .sort((a, b) => b.minWidth - a.minWidth)
      : [];

    if (breakpoints.length > 0) {
      const picture = document.createElement('picture');

      breakpoints.forEach(({ minWidth, cropName }) => {
        const sourceUrl = new URL(url.href);

        sourceUrl.searchParams.set(
          'smartcrop',
          cropName
        );

        const source = document.createElement('source');

        source.srcset = sourceUrl.href;

        if (minWidth > 0) {
          source.media = `(min-width: ${minWidth}px)`;
        }

        picture.appendChild(source);
      });

      const fallbackUrl = new URL(url.href);

      fallbackUrl.searchParams.set(
        'smartcrop',
        breakpoints[breakpoints.length - 1].cropName
      );

      const img = document.createElement('img');

      img.src = fallbackUrl.href;
      img.alt = altText;
      img.loading = 'lazy';
      img.decoding = 'async';

      picture.appendChild(img);

      block.replaceChildren(picture);

    } else {
      // Use the original OpenAPI delivery URL.
      const img = document.createElement('img');

      img.src = url.href;
      img.alt = altText;
      img.loading = 'lazy';
      img.decoding = 'async';

      block.replaceChildren(img);
    }

    return;
  }

  // --------------------------------------------------
  // Unsupported delivery type
  // --------------------------------------------------

  console.warn(
    `Dynamic Media Image: Unsupported delivery type "${deliveryType}".`
  );
}