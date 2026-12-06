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
    <article className="glass-surface flex flex-col gap-4 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
      <div className="flex items-center gap-4 min-w-0">
        <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-stone-900/8 bg-[#F2EFE8]/80 p-1.5 dark:border-white/8 dark:bg-[#13161C]/80">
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
          <h3 className="truncate font-serif text-base sm:text-lg font-semibold text-[#1F242D] dark:text-[#ECEAE3]">
            {product.title}
          </h3>
          <p className="mt-1 text-sm text-[#5B626E] dark:text-[#A4AAB5]">
            PKR {Number(product.price || 0).toLocaleString()} each
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 sm:justify-end">
        <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#5B626E] dark:text-[#A4AAB5]">
          Qty
          <input
            type="number"
            min="1"
            max={product.inventory || undefined}
            value={item.quantity}
            onChange={(e) => handleQuantityChange(Number(e.target.value))}
            className="ui-input w-16 py-1.5 text-center"
          />
        </label>

        <p className="min-w-[110px] text-right text-sm font-semibold text-[#1F242D] dark:text-[#ECEAE3]">
          PKR {(Number(product.price || 0) * item.quantity).toLocaleString()}
        </p>

        <button
          type="button"
          onClick={handleRemove}
          className="ui-btn-danger px-3 py-1.5"
        >
          Remove
        </button>
      </div>
    </article>
  );
};

export default CartItem;
