import { useCallback, useEffect, useState } from "react";
import { addAddress, deleteAddress, getProfile, updateProfile } from "../api.js";
import { useAuth } from "../context/AuthContext.jsx";
import SellerToBuyerConversionCard from "../components/SellerToBuyerConversionCard.jsx";

const inputClass = "ui-input w-full";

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
    return (
      <div className="mx-auto max-w-4xl py-12">
        <div className="glass-surface inline-block rounded-2xl px-6 py-4">
          <p className="text-sm text-[#5B626E] animate-pulse dark:text-[#A4AAB5]">Loading profile…</p>
        </div>
      </div>
    );
  }

  return (
    <main className="mx-auto max-w-4xl space-y-7 py-6">
      <header>
        <p className="ui-eyebrow">
          Account
        </p>
        <h1 className="ui-page-title mt-1.5">
          Your profile
        </h1>
      </header>

      {error && (
        <p className="rounded-xl border border-rose-300/80 bg-rose-50/80 p-3.5 text-sm text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200">
          {error}
        </p>
      )}
      {message && (
        <p className="rounded-xl border border-emerald-300/80 bg-emerald-50/80 p-3.5 text-sm text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300">
          {message}
        </p>
      )}

      <section className="glass-surface rounded-2xl p-6">
        <h2 className="ui-section-title mb-4">
          Personal and shop details
        </h2>
        <form onSubmit={saveProfile} className="grid gap-3.5 sm:grid-cols-2">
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
            className="ui-btn-primary py-3 sm:col-span-2"
          >
            Save profile
          </button>
        </form>
      </section>

      <section className="glass-surface rounded-2xl p-6">
        <h2 className="ui-section-title mb-4">
          Delivery addresses
        </h2>
        <div className="mb-5 space-y-2.5">
          {(profile.addresses || []).map((item) => (
            <div
              key={item._id}
              className="glass-subtle flex justify-between gap-4 rounded-xl p-3.5 text-sm text-[#1F242D] dark:text-[#ECEAE3]"
            >
              <div>
                <b className="font-semibold">
                  {item.label} {item.isDefault && "· Default"}
                </b>
                <p className="mt-0.5 text-xs text-[#4F5663] dark:text-[#B8BDC7]">
                  {item.recipient} · {item.phone}
                </p>
                <p className="text-xs text-[#5B626E] dark:text-[#A4AAB5]">
                  {item.line1} {item.line2} · {item.city} {item.province} {item.postalCode}
                </p>
              </div>
              <button
                type="button"
                className="ui-btn-danger self-start px-3 py-1"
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
        <form onSubmit={saveAddress} className="grid gap-3.5 sm:grid-cols-2">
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
          <label className="flex items-center gap-2 text-sm text-[#4F5663] dark:text-[#B8BDC7]">
            <input
              type="checkbox"
              checked={address.isDefault}
              onChange={(e) => setAddress({ ...address, isDefault: e.target.checked })}
              className="h-4 w-4 rounded accent-[#273647] dark:accent-[#E7E4DC]"
            />{" "}
            Set as default
          </label>
          <button
            type="submit"
            className="ui-btn-primary py-3"
          >
            Add address
          </button>
        </form>
      </section>

      {profile.role === "seller" && <SellerToBuyerConversionCard />}
    </main>
  );
}
