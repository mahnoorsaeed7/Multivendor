import { useCallback, useEffect, useState } from "react";
import { addAddress, deleteAddress, getProfile, updateProfile } from "../api.js";
import { useAuth } from "../context/AuthContext.jsx";
import SellerToBuyerConversionCard from "../components/SellerToBuyerConversionCard.jsx";

const inputClass =
  "w-full border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100";

export default function Profile() {
  const { refreshUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({
    name: "",
    phone: "",
    origin: "",
    biography: "",
    shopName: "",
    shopDescription: "",
  });
  const [address, setAddress] = useState({
    label: "Home",
    recipient: "",
    phone: "",
    line1: "",
    line2: "",
    city: "",
    province: "",
    postalCode: "",
    isDefault: true,
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const result = await getProfile();
    setProfile(result);
    setForm({
      name: result.name || "",
      phone: result.phone || "",
      origin: result.origin || "",
      biography: result.biography || "",
      shopName: result.shopName || "",
      shopDescription: result.shopDescription || "",
    });
  }, []);

  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, [load]);

  const saveProfile = async (e) => {
    e.preventDefault();
    try {
      setError("");
      await updateProfile(form);
      await refreshUser();
      await load();
      setMessage("Profile updated.");
    } catch (e2) {
      setError(e2.message);
    }
  };

  const saveAddress = async (e) => {
    e.preventDefault();
    try {
      setError("");
      await addAddress(address);
      setAddress({
        label: "Home",
        recipient: "",
        phone: "",
        line1: "",
        line2: "",
        city: "",
        province: "",
        postalCode: "",
        isDefault: false,
      });
      await load();
      setMessage("Address saved.");
    } catch (e2) {
      setError(e2.message);
    }
  };

  if (!profile) {
    return <p className="py-12 text-neutral-600 dark:text-neutral-400">Loading profile…</p>;
  }

  return (
    <main className="mx-auto max-w-4xl space-y-7 py-8">
      <header>
        <p className="text-xs uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
          Account
        </p>
        <h1 className="mt-2 font-serif text-4xl text-neutral-900 dark:text-neutral-100">
          Your profile
        </h1>
      </header>

      {error && (
        <p className="border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
          {error}
        </p>
      )}
      {message && <p className="text-sm text-emerald-700 dark:text-emerald-400">{message}</p>}

      <section className="border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900">
        <h2 className="mb-4 font-serif text-2xl text-neutral-900 dark:text-neutral-100">
          Personal and shop details
        </h2>
        <form onSubmit={saveProfile} className="grid gap-3 sm:grid-cols-2">
          <input
            className={inputClass}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Full name"
            required
          />
          <input
            className={inputClass}
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            placeholder="Phone"
          />
          <input
            className={inputClass}
            value={form.origin}
            onChange={(e) => setForm({ ...form, origin: e.target.value })}
            placeholder="City / location"
          />
          <input
            className={inputClass}
            value={form.shopName}
            onChange={(e) => setForm({ ...form, shopName: e.target.value })}
            placeholder="Shop name (seller)"
          />
          <textarea
            className={`${inputClass} sm:col-span-2`}
            rows="3"
            value={form.biography}
            onChange={(e) => setForm({ ...form, biography: e.target.value })}
            placeholder="About you"
          />
          <textarea
            className={`${inputClass} sm:col-span-2`}
            rows="3"
            value={form.shopDescription}
            onChange={(e) => setForm({ ...form, shopDescription: e.target.value })}
            placeholder="Shop description"
          />
          <button
            type="submit"
            className="bg-black px-5 py-3 text-xs font-bold uppercase text-white sm:col-span-2 dark:bg-white dark:text-neutral-950"
          >
            Save profile
          </button>
        </form>
      </section>

      <section className="border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900">
        <h2 className="mb-4 font-serif text-2xl text-neutral-900 dark:text-neutral-100">
          Delivery addresses
        </h2>
        <div className="mb-5 space-y-2">
          {(profile.addresses || []).map((item) => (
            <div
              key={item._id}
              className="flex justify-between gap-4 border-b border-neutral-200 pb-3 text-sm text-neutral-800 dark:border-neutral-800 dark:text-neutral-200"
            >
              <div>
                <b>
                  {item.label} {item.isDefault && "· Default"}
                </b>
                <p>
                  {item.recipient} · {item.phone}
                </p>
                <p className="text-neutral-600 dark:text-neutral-400">
                  {item.line1} {item.line2} · {item.city} {item.province} {item.postalCode}
                </p>
              </div>
              <button
                type="button"
                className="text-xs text-red-700 dark:text-red-400"
                onClick={async () => {
                  await deleteAddress(item._id);
                  await load();
                }}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
        <form onSubmit={saveAddress} className="grid gap-3 sm:grid-cols-2">
          <input
            className={inputClass}
            placeholder="Address label"
            value={address.label}
            onChange={(e) => setAddress({ ...address, label: e.target.value })}
          />
          <input
            className={inputClass}
            placeholder="Recipient name"
            value={address.recipient}
            onChange={(e) => setAddress({ ...address, recipient: e.target.value })}
            required
          />
          <input
            className={inputClass}
            placeholder="Phone"
            value={address.phone}
            onChange={(e) => setAddress({ ...address, phone: e.target.value })}
            required
          />
          <input
            className={inputClass}
            placeholder="Address line 1"
            value={address.line1}
            onChange={(e) => setAddress({ ...address, line1: e.target.value })}
            required
          />
          <input
            className={inputClass}
            placeholder="Address line 2"
            value={address.line2}
            onChange={(e) => setAddress({ ...address, line2: e.target.value })}
          />
          <input
            className={inputClass}
            placeholder="City"
            value={address.city}
            onChange={(e) => setAddress({ ...address, city: e.target.value })}
            required
          />
          <input
            className={inputClass}
            placeholder="Province"
            value={address.province}
            onChange={(e) => setAddress({ ...address, province: e.target.value })}
          />
          <input
            className={inputClass}
            placeholder="Postal code"
            value={address.postalCode}
            onChange={(e) => setAddress({ ...address, postalCode: e.target.value })}
          />
          <label className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
            <input
              type="checkbox"
              checked={address.isDefault}
              onChange={(e) => setAddress({ ...address, isDefault: e.target.checked })}
            />{" "}
            Set as default
          </label>
          <button
            type="submit"
            className="bg-black px-5 py-3 text-xs font-bold uppercase text-white dark:bg-white dark:text-neutral-950"
          >
            Add address
          </button>
        </form>
      </section>

      {profile.role === "seller" && <SellerToBuyerConversionCard />}
    </main>
  );
}
