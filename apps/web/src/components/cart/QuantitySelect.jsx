/** The number of pieces of one line of the bag, as a list for small screens. */
export default function QuantitySelect({ item, onChange }) {
  const most = item.stock > 0 ? Math.min(9, item.stock) : 9;
  return (
    <select
      aria-label={`Quantity of ${item.name}`}
      value={item.quantity}
      onChange={(event) => onChange(item.id, Number(event.target.value))}
      className="form-select rounded-md bg-white px-2 py-1 text-xs outline-1 outline-offset-1 outline-line-control focus:outline-2 focus:-outline-offset-2 focus:outline-indigo-600 dark:bg-neutral-800"
    >
      {/* More than 9 can be in the bag: the buttons of wide screens have no such end. */}
      {Array.from({ length: Math.max(most, item.quantity) }, (_, index) => (
        <option key={index + 1} value={index + 1}>
          {index + 1}
        </option>
      ))}
    </select>
  );
}
