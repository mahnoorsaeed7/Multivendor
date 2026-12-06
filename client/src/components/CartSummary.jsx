const CartSummary = ({ items }) => {
  const subtotal = (items || []).reduce((total, item) => {
    const price = item?.product?.price || 0;
    return total + price * (item?.quantity || 0);
  }, 0);

  return (
    <section className="glass-surface rounded-2xl p-6">
      <h2 className="ui-section-title">Cart Summary</h2>

      <div className="mt-4 space-y-2.5 text-sm">
        <div className="flex justify-between text-[#5B626E] dark:text-[#A4AAB5]">
          <span>Subtotal</span>
          <span>PKR {subtotal.toLocaleString()}</span>
        </div>
        <div className="flex justify-between border-t border-stone-900/8 pt-3 font-semibold text-[#1F242D] dark:border-white/8 dark:text-[#ECEAE3]">
          <span>Estimated Total</span>
          <span>PKR {subtotal.toLocaleString()}</span>
        </div>
      </div>
    </section>
  );
};

export default CartSummary;
