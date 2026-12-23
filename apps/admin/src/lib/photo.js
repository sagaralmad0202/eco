/**
 * A small copy of a Cloudinary photo. Originals are several megabytes, far too
 * heavy for a list. Photos stored anywhere else are used as they are.
 */
export function photo(url, width) {
  if (!url?.startsWith('https://res.cloudinary.com/')) return url
  return url.replace(/\/upload\/(?=v\d+\/)/, `/upload/f_auto,q_auto,c_limit,w_${width}/`)
}
