/** One grey block of a page outline. Say its size with classes. */
export default function Bone({ className = "", style }) {
  const round = className.includes("rounded") ? "" : "rounded";
  return <div style={style} className={`animate-pulse bg-neutral-200 dark:bg-neutral-800 ${round} ${className}`} />;
}
