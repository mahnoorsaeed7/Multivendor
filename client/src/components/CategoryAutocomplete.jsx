import { useId, useMemo, useState } from "react";

const CategoryAutocomplete = ({
  value,
  onChange,
  categories = [],
  placeholder = "Category (select existing or type new)",
  required = false,
  className = "",
}) => {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const listId = useId();

  const suggestions = useMemo(() => {
    const query = String(value || "").trim().toLowerCase();
    return categories.filter((cat) => {
      const label = typeof cat === "string" ? cat : cat.label;
      if (!label) return false;
      if (!query) return true;
      return label.toLowerCase().includes(query);
    });
  }, [categories, value]);

  const selectLabel = (item) => {
    const label = typeof item === "string" ? item : item.label;
    onChange(label);
    setOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (event) => {
    if (!open && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      setOpen(true);
      return;
    }
    if (!open || suggestions.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (event.key === "Enter" && activeIndex >= 0 && suggestions[activeIndex]) {
      event.preventDefault();
      selectLabel(suggestions[activeIndex]);
    } else if (event.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  return (
    <div className="relative">
      <input
        type="text"
        role="combobox"
        aria-expanded={open && suggestions.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        placeholder={placeholder}
        value={value}
        required={required}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          setTimeout(() => setOpen(false), 150);
        }}
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
          setActiveIndex(-1);
        }}
        onKeyDown={handleKeyDown}
        className={
          className ||
          "ui-input w-full"
        }
      />
      {open && suggestions.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="glass-modal absolute z-20 mt-1.5 max-h-48 w-full overflow-y-auto rounded-xl p-1"
        >
          {suggestions.map((item, idx) => {
            const label = typeof item === "string" ? item : item.label;
            const key = typeof item === "string" ? item.toLowerCase() : item.key;
            const isHighlighted = idx === activeIndex;
            return (
              <li
                key={key}
                role="option"
                aria-selected={isHighlighted}
                onMouseDown={(event) => {
                  event.preventDefault();
                  selectLabel(item);
                }}
                className={`cursor-pointer rounded-lg px-3 py-2 text-sm transition-colors ${
                  isHighlighted
                    ? "bg-[#273647] text-[#F8F7F4] dark:bg-[#E7E4DC] dark:text-[#15181E]"
                    : "text-[#1F242D] hover:bg-stone-900/5 dark:text-[#ECEAE3] dark:hover:bg-white/8"
                }`}
              >
                {label}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default CategoryAutocomplete;
