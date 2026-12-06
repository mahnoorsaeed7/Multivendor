import { useCart } from "../context/CartContext.jsx";

const fallbackImage = "https://images.unsplash.com/photo-1595187365443-f1b37c7a408a?w=500";

const CartItem = ({ item }) => {
  const { updateItem, removeItem } = useCart();
  const product = item?.product;

  if (!product) return null;

  const handleQuantityChange = async (quantity) => {
    if (!Number.isInteger(quantity) || quantity < 1) return;
    try {
      await updateItem(product._id, quantity);
    } catch (error) {
      console.error(error);
    }
  };

  const handleRemove = async () => {
    try {
      await removeItem(product._id);
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <article className="flex flex-col gap-4 border border-neutral-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-neutral-800 dark:bg-neutral-900">
      <div className="flex items-center gap-4 min-w-0">
        <div className="h-20 w-20 shrink-0 border border-neutral-200 bg-neutral-50 p-1.5 dark:border-neutral-700 dark:bg-neutral-950">
          <img
            src={product.image || fallbackImage}
            alt={product.title}
            onError={(e) => {
              e.currentTarget.src = fallbackImage;
            }}
            className="h-full w-full object-contain"
          />
        </div>
        <div className="min-w-0">
          <h3 className="truncate font-serif text-lg text-neutral-900 dark:text-neutral-100">
            {product.title}
          </h3>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            PKR {Number(product.price || 0).toLocaleString()} each
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 sm:justify-end">
        <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
          Qty
          <input
            type="number"
            min="1"
            max={product.inventory || undefined}
            value={item.quantity}
            onChange={(e) => handleQuantityChange(Number(e.target.value))}
            className="w-16 border border-neutral-300 bg-white px-2 py-1 text-center text-sm text-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
          />
        </label>

        <p className="min-w-[110px] text-right text-sm font-semibold text-neutral-900 dark:text-neutral-100">
          PKR {(Number(product.price || 0) * item.quantity).toLocaleString()}
        </p>

        <button
          type="button"
          onClick={handleRemove}
          className="text-xs font-semibold uppercase tracking-wider text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
        >
          Remove
        </button>
      </div>
    </article>
  );
};

export default CartItem;
