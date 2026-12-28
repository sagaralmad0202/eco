import ProductCard from "../product/ProductCard";
import ProductCardSkeleton from "../skeletons/ProductCardSkeleton";

export default function ProductGrid({ products = [], loading = false, onQuickView }) {
  return (
    <div className="catalog-grid w-full">
      {loading
        ? Array.from({ length: 8 }).map((_, index) => (
            <ProductCardSkeleton key={`skeleton-${index}`} gridMode />
          ))
        : products.map((product, index) => (
            <ProductCard
              key={product.id}
              data={product}
              gridMode={true}
              imagePriority={index === 0}
              onQuickView={onQuickView}
            />
          ))}
    </div>
  );
}
