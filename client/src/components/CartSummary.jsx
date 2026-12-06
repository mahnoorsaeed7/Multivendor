const CartSummary = ({ items }) => {
  const subtotal = (items || []).reduce((total, item) => {
    const price = item?.product?.price || 0;
    return total + price * (item?.quantity || 0);
  }, 0);

  return (
    <section className="border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900">
      <h2 className="font-serif text-2xl text-neutral-900 dark:text-neutral-100">Cart Summary</h2>

      <div className="mt-4 space-y-2 text-sm">
        <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
          <span>Subtotal</span>
          <span>PKR {subtotal.toLocaleString()}</span>
        </div>
        <div className="flex justify-between border-t border-neutral-200 pt-3 font-semibold text-neutral-900 dark:border-neutral-800 dark:text-neutral-100">
          <span>Estimated Total</span>
          <span>PKR {subtotal.toLocaleString()}</span>
        </div>
      </div>
    </section>
  );
};

export default CartSummary;
