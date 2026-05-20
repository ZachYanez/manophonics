"use client";

import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from "react";

import { instrumentCatalogByCategory, marketplaceCountries } from "@/lib/marketplace-data";
import { useMarketplace } from "@/lib/marketplace-store";
import {
  CARRIER_PACKAGE_LIMITS,
  DEFAULT_PERCUSSION_HS_CODE,
  getPreferredShippingProvider,
  validateCarrierShippingProfile,
} from "@/lib/shipping";
import {
  AccountProfile,
  DutyPaymentTerm,
  ListingShippingProfile,
  ShippingLabelProvider,
  SizeTier,
  VendorShipFromAddress,
} from "@/types/marketplace";

type ListingFormState = {
  title: string;
  instrumentType: string;
  size: SizeTier;
  priceUsd: number;
  material: string;
  finish: string;
  description: string;
  inStock: number;
  image: string;
  packageWeightLb: number;
  packageLengthIn: number;
  packageWidthIn: number;
  packageHeightIn: number;
  originCountrySlug: string;
  hsCode: string;
  customsDescription: string;
  materialsDeclaration: string;
  containsEndangeredMaterials: boolean;
  citesPermitNumber: string;
  declaredValueUsd: number;
  fragile: boolean;
  insuranceRequested: boolean;
  insuranceValueUsd: number;
  oversized: boolean;
  dutyPaymentTerm: DutyPaymentTerm;
  preferredShippingProvider: ShippingLabelProvider;
  measurementsConfirmed: boolean;
};

const emptyListingForm: ListingFormState = {
  title: "",
  instrumentType: "",
  size: "medium",
  priceUsd: 250,
  material: "",
  finish: "",
  description: "",
  inStock: 1,
  image: "",
  packageWeightLb: 8,
  packageLengthIn: 22,
  packageWidthIn: 16,
  packageHeightIn: 12,
  originCountrySlug: "united-states",
  hsCode: DEFAULT_PERCUSSION_HS_CODE,
  customsDescription: "",
  materialsDeclaration: "",
  containsEndangeredMaterials: false,
  citesPermitNumber: "",
  declaredValueUsd: 250,
  fragile: true,
  insuranceRequested: true,
  insuranceValueUsd: 250,
  oversized: false,
  dutyPaymentTerm: "dap",
  preferredShippingProvider: "shippo",
  measurementsConfirmed: false,
};

const emptyAccountForm: AccountProfile = {
  name: "",
  email: "",
  phone: "",
  role: "buyer",
  countrySlug: "united-states",
  streetAddress: "",
  addressLine2: "",
  city: "",
  region: "",
  postalCode: "",
  vendorSlug: "",
};

const emptyShipFromForm: VendorShipFromAddress = {
  label: "Primary workshop",
  contactName: "",
  company: "",
  email: "",
  phone: "",
  streetAddress: "",
  addressLine2: "",
  city: "",
  region: "",
  postalCode: "",
  countrySlug: "united-states",
  isDefault: true,
  validationStatus: "unverified",
  validationMessage: "",
};

function avatarStyle(url?: string) {
  return url ? { backgroundImage: `url(${JSON.stringify(url)})` } : undefined;
}

export function AccountView() {
  const {
    account,
    authReady,
    supabaseConfigured,
    saveAccount,
    registerAccount,
    loginAccount,
    logoutAccount,
    addVendorListing,
    uploadVendorProfileImage,
    buyerOrders,
    allVendors,
    allListings,
    vendorShipFromAddresses,
    saveVendorShipFromAddress,
  } = useMarketplace();

  const [message, setMessage] = useState("");
  const [listingMessage, setListingMessage] = useState("");
  const [listingForm, setListingForm] = useState<ListingFormState>(emptyListingForm);

  const [registerPassword, setRegisterPassword] = useState("");
  const [registerForm, setRegisterForm] = useState<AccountProfile>(emptyAccountForm);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  const [profileForm, setProfileForm] = useState<AccountProfile>(emptyAccountForm);
  const [profileImageMessage, setProfileImageMessage] = useState("");
  const [profileImageUploading, setProfileImageUploading] = useState(false);
  const [shipFromForm, setShipFromForm] = useState<VendorShipFromAddress>(emptyShipFromForm);
  const [shipFromMessage, setShipFromMessage] = useState("");

  function listingShippingProfileFromForm(): ListingShippingProfile {
    return {
      weightLb: listingForm.packageWeightLb,
      lengthIn: listingForm.packageLengthIn,
      widthIn: listingForm.packageWidthIn,
      heightIn: listingForm.packageHeightIn,
      originCountrySlug: listingForm.originCountrySlug,
      hsCode: listingForm.hsCode.trim(),
      customsDescription: listingForm.customsDescription.trim(),
      materialsDeclaration: listingForm.materialsDeclaration.trim(),
      containsEndangeredMaterials: listingForm.containsEndangeredMaterials,
      citesPermitNumber: listingForm.citesPermitNumber.trim(),
      declaredValueUsd: listingForm.declaredValueUsd,
      fragile: listingForm.fragile,
      insuranceRequested: listingForm.insuranceRequested,
      insuranceValueUsd: listingForm.insuranceRequested ? listingForm.insuranceValueUsd : undefined,
      oversized: listingForm.oversized,
      dutyPaymentTerm: listingForm.dutyPaymentTerm,
      preferredShippingProvider: listingForm.preferredShippingProvider,
    };
  }

  useEffect(() => {
    if (!account) {
      return;
    }

    setProfileForm(account);
    setShipFromForm((prev) => ({
      ...prev,
      contactName: prev.contactName || account.name,
      company: prev.company || account.name,
      email: prev.email || account.email,
      phone: prev.phone || account.phone,
      streetAddress: prev.streetAddress || account.streetAddress,
      addressLine2: prev.addressLine2 || account.addressLine2,
      city: prev.city || account.city,
      region: prev.region || account.region,
      postalCode: prev.postalCode || account.postalCode,
      countrySlug: prev.countrySlug || account.countrySlug,
    }));
  }, [account]);

  useEffect(() => {
    const defaultAddress = vendorShipFromAddresses.find((address) => address.isDefault);
    if (defaultAddress) {
      setShipFromForm(defaultAddress);
    }
  }, [vendorShipFromAddresses]);

  const myListings = useMemo(() => {
    if (!account || account.role !== "vendor") {
      return [];
    }

    const matchedVendors = allVendors.filter((vendor) => {
      const bySlug = account.vendorSlug
        ? vendor.slug.toLowerCase() === account.vendorSlug!.toLowerCase()
        : false;
      const byName = vendor.displayName.toLowerCase() === account.name.toLowerCase();
      return bySlug || byName;
    });

    const ids = new Set(matchedVendors.map((vendor) => vendor.id));
    return allListings.filter((listing) => ids.has(listing.vendorId));
  }, [account, allListings, allVendors]);

  const hasDefaultShipFromAddress = useMemo(
    () => vendorShipFromAddresses.some((address) => address.isDefault),
    [vendorShipFromAddresses],
  );

  async function handleRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("Creating account...");

    const result = await registerAccount(registerForm, registerPassword);
    setMessage(result.message);

    if (result.ok) {
      setRegisterPassword("");
    }
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("Signing in...");

    const result = await loginAccount(loginEmail, loginPassword);
    setMessage(result.message);

    if (result.ok) {
      setLoginPassword("");
    }
  }

  async function handleAccountUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await saveAccount(profileForm);
    setMessage(result.message);
  }

  async function handleVendorProfileImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setProfileImageUploading(true);
    setProfileImageMessage("Uploading profile photo...");
    const result = await uploadVendorProfileImage(file);
    setProfileImageMessage(result.message);
    setProfileImageUploading(false);

    if (result.ok && result.imageUrl) {
      setProfileForm((prev) => ({ ...prev, avatarUrl: result.imageUrl }));
      event.target.value = "";
    }
  }

  async function handleVendorListingSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!listingForm.instrumentType.trim()) {
      setListingMessage("Instrument type is required. You can use any custom name.");
      return;
    }

    if (!listingForm.title.trim()) {
      setListingMessage("Listing title is required.");
      return;
    }

    if (
      listingForm.packageWeightLb <= 0 ||
      listingForm.packageLengthIn <= 0 ||
      listingForm.packageWidthIn <= 0 ||
      listingForm.packageHeightIn <= 0
    ) {
      setListingMessage("Package weight and dimensions must be greater than zero.");
      return;
    }

    if (!listingForm.hsCode.trim() || !listingForm.customsDescription.trim()) {
      setListingMessage("HS code and customs description are required for cross-border labels.");
      return;
    }

    if (!listingForm.materialsDeclaration.trim()) {
      setListingMessage("Materials declaration is required for customs screening.");
      return;
    }

    if (listingForm.containsEndangeredMaterials && !listingForm.citesPermitNumber.trim()) {
      setListingMessage("CITES permit number is required for endangered or restricted materials.");
      return;
    }

    if (listingForm.declaredValueUsd <= 0) {
      setListingMessage("Declared customs value must be greater than zero.");
      return;
    }

    const shippingProfile = listingShippingProfileFromForm();
    const carrierErrors = validateCarrierShippingProfile(shippingProfile);
    if (carrierErrors.length > 0) {
      setListingMessage(carrierErrors[0]);
      return;
    }

    if (
      listingForm.preferredShippingProvider !== "manual" &&
      !listingForm.measurementsConfirmed
    ) {
      setListingMessage("Confirm the packed weight and box dimensions before publishing a carrier-label listing.");
      return;
    }

    if (listingForm.preferredShippingProvider !== "manual" && !hasDefaultShipFromAddress) {
      setListingMessage("Save a default shipping origin before publishing a Shippo listing.");
      return;
    }

    const created = await addVendorListing({
      title: listingForm.title.trim(),
      instrumentType: listingForm.instrumentType.trim(),
      size: listingForm.size,
      priceUsd: listingForm.priceUsd,
      material: listingForm.material.trim(),
      finish: listingForm.finish.trim(),
      description: listingForm.description.trim(),
      inStock: listingForm.inStock,
      image: listingForm.image.trim(),
      shippingProfile,
    });

    if (!created) {
      setListingMessage("Unable to publish listing. Verify your vendor profile in Supabase.");
      return;
    }

    setListingForm(emptyListingForm);
    setListingMessage(`Listing added: ${created.title}`);
  }

  async function handleShipFromSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setShipFromMessage("Saving shipping origin...");
    const result = await saveVendorShipFromAddress(shipFromForm);
    setShipFromMessage(result.message);
  }

  async function handleLogout() {
    await logoutAccount();
    setMessage("Signed out.");
  }

  if (!authReady) {
    return (
      <section className="page-section">
        <header className="country-header">
          <p className="eyebrow">ACCOUNT</p>
          <h1>Loading account session...</h1>
        </header>
      </section>
    );
  }

  if (!supabaseConfigured) {
    return (
      <section className="page-section">
        <header className="country-header">
          <p className="eyebrow">ACCOUNT</p>
          <h1>Supabase not configured</h1>
          <p>
            Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>{" "}
            in your environment before account, checkout, and shipping backend features can run.
          </p>
        </header>
      </section>
    );
  }

  return (
    <section className="page-section">
      <header className="country-header">
        <p className="eyebrow">ACCOUNT</p>
        <h1>Buyer + Vendor Access</h1>
        <p>
          Authentication, profiles, listings, checkout records, and shipment confirmations now run
          against Supabase.
        </p>
      </header>

      {!account ? (
        <div className="auth-split-grid">
          <form className="form-card" onSubmit={handleRegister}>
            <h2>Create account</h2>
            <div className="form-grid">
              <label>
                Full Name
                <input
                  required
                  value={registerForm.name}
                  onChange={(event) =>
                    setRegisterForm((prev) => ({ ...prev, name: event.target.value }))
                  }
                />
              </label>

              <label>
                Email
                <input
                  type="email"
                  required
                  value={registerForm.email}
                  onChange={(event) =>
                    setRegisterForm((prev) => ({ ...prev, email: event.target.value }))
                  }
                />
              </label>

              <label>
                Phone
                <input
                  type="tel"
                  required
                  value={registerForm.phone}
                  onChange={(event) =>
                    setRegisterForm((prev) => ({ ...prev, phone: event.target.value }))
                  }
                />
              </label>

              <label>
                Password
                <input
                  type="password"
                  minLength={8}
                  required
                  value={registerPassword}
                  onChange={(event) => setRegisterPassword(event.target.value)}
                />
              </label>

              <label>
                Role
                <select
                  value={registerForm.role}
                  onChange={(event) =>
                    setRegisterForm((prev) => ({
                      ...prev,
                      role: event.target.value as AccountProfile["role"],
                    }))
                  }
                >
                  <option value="buyer">Buyer</option>
                  <option value="vendor">Vendor</option>
                </select>
              </label>

              <label>
                Country
                <select
                  value={registerForm.countrySlug}
                  onChange={(event) =>
                    setRegisterForm((prev) => ({ ...prev, countrySlug: event.target.value }))
                  }
                >
                  {marketplaceCountries.map((country) => (
                    <option key={country.slug} value={country.slug}>
                      {country.name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Street Address
                <input
                  required
                  value={registerForm.streetAddress}
                  onChange={(event) =>
                    setRegisterForm((prev) => ({ ...prev, streetAddress: event.target.value }))
                  }
                />
              </label>

              <label>
                Address Line 2
                <input
                  value={registerForm.addressLine2 ?? ""}
                  onChange={(event) =>
                    setRegisterForm((prev) => ({ ...prev, addressLine2: event.target.value }))
                  }
                />
              </label>

              <label>
                City
                <input
                  required
                  value={registerForm.city}
                  onChange={(event) =>
                    setRegisterForm((prev) => ({ ...prev, city: event.target.value }))
                  }
                />
              </label>

              <label>
                State / Province
                <input
                  required
                  value={registerForm.region}
                  onChange={(event) =>
                    setRegisterForm((prev) => ({ ...prev, region: event.target.value }))
                  }
                />
              </label>

              <label>
                Postal Code
                <input
                  required
                  value={registerForm.postalCode}
                  onChange={(event) =>
                    setRegisterForm((prev) => ({ ...prev, postalCode: event.target.value }))
                  }
                />
              </label>

              {registerForm.role === "vendor" ? (
                <label>
                  Vendor Handle (optional)
                  <input
                    value={registerForm.vendorSlug ?? ""}
                    onChange={(event) =>
                      setRegisterForm((prev) => ({ ...prev, vendorSlug: event.target.value }))
                    }
                    placeholder="my-handmade-drums"
                  />
                </label>
              ) : null}
            </div>

            <button type="submit" className="primary-button">
              Create Account
            </button>
          </form>

          <form className="form-card" onSubmit={handleLogin}>
            <h2>Sign in</h2>
            <div className="form-grid">
              <label>
                Email
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(event) => setLoginEmail(event.target.value)}
                />
              </label>

              <label>
                Password
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(event) => setLoginPassword(event.target.value)}
                />
              </label>
            </div>

            <button type="submit" className="primary-button">
              Sign In
            </button>
          </form>
        </div>
      ) : (
        <>
          <form className="form-card" onSubmit={handleAccountUpdate}>
            <h2>Your profile</h2>
            <div className="form-grid">
              <label>
                Full Name
                <input
                  required
                  value={profileForm.name}
                  onChange={(event) =>
                    setProfileForm((prev) => ({ ...prev, name: event.target.value }))
                  }
                />
              </label>

              <label>
                Email
                <input value={profileForm.email} disabled />
              </label>

              <label>
                Phone
                <input
                  type="tel"
                  required
                  value={profileForm.phone}
                  onChange={(event) =>
                    setProfileForm((prev) => ({ ...prev, phone: event.target.value }))
                  }
                />
              </label>

              <label>
                Role
                <select
                  value={profileForm.role}
                  onChange={(event) =>
                    setProfileForm((prev) => ({
                      ...prev,
                      role: event.target.value as AccountProfile["role"],
                    }))
                  }
                >
                  <option value="buyer">Buyer</option>
                  <option value="vendor">Vendor</option>
                </select>
              </label>

              <label>
                Country
                <select
                  value={profileForm.countrySlug}
                  onChange={(event) =>
                    setProfileForm((prev) => ({ ...prev, countrySlug: event.target.value }))
                  }
                >
                  {marketplaceCountries.map((country) => (
                    <option key={country.slug} value={country.slug}>
                      {country.name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Street Address
                <input
                  required
                  value={profileForm.streetAddress}
                  onChange={(event) =>
                    setProfileForm((prev) => ({ ...prev, streetAddress: event.target.value }))
                  }
                />
              </label>

              <label>
                Address Line 2
                <input
                  value={profileForm.addressLine2 ?? ""}
                  onChange={(event) =>
                    setProfileForm((prev) => ({ ...prev, addressLine2: event.target.value }))
                  }
                />
              </label>

              <label>
                City
                <input
                  required
                  value={profileForm.city}
                  onChange={(event) =>
                    setProfileForm((prev) => ({ ...prev, city: event.target.value }))
                  }
                />
              </label>

              <label>
                State / Province
                <input
                  required
                  value={profileForm.region}
                  onChange={(event) =>
                    setProfileForm((prev) => ({ ...prev, region: event.target.value }))
                  }
                />
              </label>

              <label>
                Postal Code
                <input
                  required
                  value={profileForm.postalCode}
                  onChange={(event) =>
                    setProfileForm((prev) => ({ ...prev, postalCode: event.target.value }))
                  }
                />
              </label>

              {profileForm.role === "vendor" ? (
                <label>
                  Vendor Handle
                  <input
                    value={profileForm.vendorSlug ?? ""}
                    onChange={(event) =>
                      setProfileForm((prev) => ({ ...prev, vendorSlug: event.target.value }))
                    }
                  />
                </label>
              ) : null}
            </div>

            {profileForm.role === "vendor" ? (
              <div className="profile-image-field">
                <div
                  className="profile-image-preview"
                  style={avatarStyle(profileForm.avatarUrl)}
                  aria-hidden="true"
                >
                  {profileForm.avatarUrl ? null : (
                    <span>{profileForm.name.slice(0, 2).toUpperCase() || "SS"}</span>
                  )}
                </div>

                <div>
                  <label>
                    Profile Photo
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={profileImageUploading}
                      onChange={handleVendorProfileImageChange}
                    />
                  </label>
                  <p className="muted-text">JPG, PNG, or WebP under 2 MB.</p>
                  {profileImageMessage ? (
                    <p className="status-message">{profileImageMessage}</p>
                  ) : null}
                </div>
              </div>
            ) : null}

            <div className="account-actions-row">
              <button type="submit" className="primary-button">
                Save Profile
              </button>
              <button type="button" className="ghost-button" onClick={handleLogout}>
                Sign Out
              </button>
            </div>
          </form>

          {profileForm.role === "vendor" ? (
            <>
            <section className="form-card">
              <h2>Shipping origin</h2>
              <form onSubmit={handleShipFromSubmit} className="form-grid">
                <label>
                  Label
                  <input
                    required
                    value={shipFromForm.label}
                    onChange={(event) =>
                      setShipFromForm((prev) => ({ ...prev, label: event.target.value }))
                    }
                  />
                </label>

                <label>
                  Contact Name
                  <input
                    required
                    value={shipFromForm.contactName}
                    onChange={(event) =>
                      setShipFromForm((prev) => ({ ...prev, contactName: event.target.value }))
                    }
                  />
                </label>

                <label>
                  Company
                  <input
                    value={shipFromForm.company ?? ""}
                    onChange={(event) =>
                      setShipFromForm((prev) => ({ ...prev, company: event.target.value }))
                    }
                  />
                </label>

                <label>
                  Email
                  <input
                    type="email"
                    required
                    value={shipFromForm.email}
                    onChange={(event) =>
                      setShipFromForm((prev) => ({ ...prev, email: event.target.value }))
                    }
                  />
                </label>

                <label>
                  Phone
                  <input
                    type="tel"
                    required
                    value={shipFromForm.phone}
                    onChange={(event) =>
                      setShipFromForm((prev) => ({ ...prev, phone: event.target.value }))
                    }
                  />
                </label>

                <label>
                  Country
                  <select
                    value={shipFromForm.countrySlug}
                    onChange={(event) =>
                      setShipFromForm((prev) => ({ ...prev, countrySlug: event.target.value }))
                    }
                  >
                    {marketplaceCountries.map((country) => (
                      <option key={country.slug} value={country.slug}>
                        {country.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Street Address
                  <input
                    required
                    value={shipFromForm.streetAddress}
                    onChange={(event) =>
                      setShipFromForm((prev) => ({ ...prev, streetAddress: event.target.value }))
                    }
                  />
                </label>

                <label>
                  Address Line 2
                  <input
                    value={shipFromForm.addressLine2 ?? ""}
                    onChange={(event) =>
                      setShipFromForm((prev) => ({ ...prev, addressLine2: event.target.value }))
                    }
                  />
                </label>

                <label>
                  City
                  <input
                    required
                    value={shipFromForm.city}
                    onChange={(event) =>
                      setShipFromForm((prev) => ({ ...prev, city: event.target.value }))
                    }
                  />
                </label>

                <label>
                  State / Province
                  <input
                    required
                    value={shipFromForm.region}
                    onChange={(event) =>
                      setShipFromForm((prev) => ({ ...prev, region: event.target.value }))
                    }
                  />
                </label>

                <label>
                  Postal Code
                  <input
                    required
                    value={shipFromForm.postalCode}
                    onChange={(event) =>
                      setShipFromForm((prev) => ({ ...prev, postalCode: event.target.value }))
                    }
                  />
                </label>

                <label className="toggle-row">
                  <input
                    type="checkbox"
                    checked={shipFromForm.isDefault}
                    onChange={(event) =>
                      setShipFromForm((prev) => ({ ...prev, isDefault: event.target.checked }))
                    }
                  />
                  Default origin
                </label>

                <button type="submit" className="primary-button">
                  Save Shipping Origin
                </button>
              </form>

              {shipFromMessage ? <p className="status-message">{shipFromMessage}</p> : null}
              {shipFromForm.validationMessage ? (
                <p className="muted-text">
                  {shipFromForm.validationStatus.toUpperCase()}: {shipFromForm.validationMessage}
                </p>
              ) : null}
            </section>

            <section className="form-card">
              <h2>List your instrument</h2>
              <p className="muted-text">
                SoundSource is open to any handmade instrument — percussion, guitar, bass, synthesizer, experimental, and everything in between. Select from the catalog or type your own name.
              </p>

              <form onSubmit={handleVendorListingSubmit} className="form-grid">
                <label>
                  Listing Title
                  <input
                    required
                    value={listingForm.title}
                    onChange={(event) =>
                      setListingForm((prev) => ({ ...prev, title: event.target.value }))
                    }
                    placeholder="Touring Clay Handpan"
                  />
                </label>

                <label>
                  Instrument Type
                  <input
                    required
                    list="instrument-catalog"
                    value={listingForm.instrumentType}
                    onChange={(event) =>
                      setListingForm((prev) => ({ ...prev, instrumentType: event.target.value }))
                    }
                    placeholder="e.g. Analog Synthesizer, Handpan, Archtop Guitar…"
                  />
                  <datalist id="instrument-catalog">
                    {Object.entries(instrumentCatalogByCategory).map(([category, instruments]) =>
                      instruments.map((instrument) => (
                        <option key={`${category}-${instrument}`} value={instrument} label={category} />
                      ))
                    )}
                  </datalist>
                </label>

                <label>
                  Size
                  <select
                    value={listingForm.size}
                    onChange={(event) =>
                      setListingForm((prev) => ({ ...prev, size: event.target.value as SizeTier }))
                    }
                  >
                    <option value="small">Small</option>
                    <option value="medium">Medium</option>
                    <option value="large">Large</option>
                  </select>
                </label>

                <label>
                  Price (USD)
                  <input
                    type="number"
                    min={10}
                    required
                    value={listingForm.priceUsd}
                    onChange={(event) =>
                      setListingForm((prev) => ({ ...prev, priceUsd: Number(event.target.value || 0) }))
                    }
                  />
                </label>

                <label>
                  Material
                  <input
                    required
                    value={listingForm.material}
                    onChange={(event) =>
                      setListingForm((prev) => ({ ...prev, material: event.target.value }))
                    }
                    placeholder="Walnut, clay, bamboo"
                  />
                </label>

                <label>
                  Finish
                  <input
                    required
                    value={listingForm.finish}
                    onChange={(event) =>
                      setListingForm((prev) => ({ ...prev, finish: event.target.value }))
                    }
                    placeholder="Matte black"
                  />
                </label>

                <label>
                  Stock
                  <input
                    type="number"
                    min={1}
                    required
                    value={listingForm.inStock}
                    onChange={(event) =>
                      setListingForm((prev) => ({ ...prev, inStock: Number(event.target.value || 1) }))
                    }
                  />
                </label>

                <label>
                  Image URL (optional)
                  <input
                    value={listingForm.image}
                    onChange={(event) =>
                      setListingForm((prev) => ({ ...prev, image: event.target.value }))
                    }
                    placeholder="https://..."
                  />
                </label>

                <fieldset className="shipping-fieldset full-width-field">
                  <legend>Shipping fields</legend>

                  <div className="shipping-field-grid">
                    <label>
                      Label Provider
                      <select
                        value={listingForm.preferredShippingProvider}
                        onChange={(event) =>
                          setListingForm((prev) => ({
                            ...prev,
                            preferredShippingProvider: event.target.value as ShippingLabelProvider,
                            measurementsConfirmed:
                              event.target.value === "manual" ? prev.measurementsConfirmed : false,
                          }))
                        }
                      >
                        <option value="shippo">Shippo</option>
                        <option value="manual">Manual freight quote</option>
                      </select>
                    </label>

                    <label>
                      Origin Country
                      <select
                        value={listingForm.originCountrySlug}
                        onChange={(event) =>
                          setListingForm((prev) => ({
                            ...prev,
                            originCountrySlug: event.target.value,
                            preferredShippingProvider: getPreferredShippingProvider(),
                            measurementsConfirmed: false,
                          }))
                        }
                      >
                        {marketplaceCountries.map((country) => (
                          <option key={country.slug} value={country.slug}>
                            {country.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label>
                      Weight (lb)
                      <input
                        type="number"
                        min={CARRIER_PACKAGE_LIMITS.minWeightLb}
                        max={CARRIER_PACKAGE_LIMITS.maxWeightLb}
                        step={0.1}
                        required
                        value={listingForm.packageWeightLb}
                        onChange={(event) =>
                          setListingForm((prev) => ({
                            ...prev,
                            packageWeightLb: Number(event.target.value || 0),
                            measurementsConfirmed: false,
                          }))
                        }
                      />
                      <span className="field-note">Packed weight with box and padding.</span>
                    </label>

                    <label>
                      Length (in)
                      <input
                        type="number"
                        min={CARRIER_PACKAGE_LIMITS.minDimensionIn}
                        max={CARRIER_PACKAGE_LIMITS.maxDimensionIn}
                        step={0.1}
                        required
                        value={listingForm.packageLengthIn}
                        onChange={(event) =>
                          setListingForm((prev) => ({
                            ...prev,
                            packageLengthIn: Number(event.target.value || 0),
                            measurementsConfirmed: false,
                          }))
                        }
                      />
                      <span className="field-note">Outside box length.</span>
                    </label>

                    <label>
                      Width (in)
                      <input
                        type="number"
                        min={CARRIER_PACKAGE_LIMITS.minDimensionIn}
                        max={CARRIER_PACKAGE_LIMITS.maxDimensionIn}
                        step={0.1}
                        required
                        value={listingForm.packageWidthIn}
                        onChange={(event) =>
                          setListingForm((prev) => ({
                            ...prev,
                            packageWidthIn: Number(event.target.value || 0),
                            measurementsConfirmed: false,
                          }))
                        }
                      />
                      <span className="field-note">Outside box width.</span>
                    </label>

                    <label>
                      Height (in)
                      <input
                        type="number"
                        min={CARRIER_PACKAGE_LIMITS.minDimensionIn}
                        max={CARRIER_PACKAGE_LIMITS.maxDimensionIn}
                        step={0.1}
                        required
                        value={listingForm.packageHeightIn}
                        onChange={(event) =>
                          setListingForm((prev) => ({
                            ...prev,
                            packageHeightIn: Number(event.target.value || 0),
                            measurementsConfirmed: false,
                          }))
                        }
                      />
                      <span className="field-note">Outside box height.</span>
                    </label>

                    <label>
                      Declared Value (USD)
                      <input
                        type="number"
                        min={1}
                        required
                        value={listingForm.declaredValueUsd}
                        onChange={(event) =>
                          setListingForm((prev) => ({
                            ...prev,
                            declaredValueUsd: Number(event.target.value || 0),
                          }))
                        }
                      />
                    </label>

                    <label>
                      Insurance Value (USD)
                      <input
                        type="number"
                        min={0}
                        value={listingForm.insuranceValueUsd}
                        onChange={(event) =>
                          setListingForm((prev) => ({
                            ...prev,
                            insuranceValueUsd: Number(event.target.value || 0),
                          }))
                        }
                      />
                    </label>

                    <label>
                      HS Code
                      <input
                        required
                        value={listingForm.hsCode}
                        onChange={(event) =>
                          setListingForm((prev) => ({ ...prev, hsCode: event.target.value }))
                        }
                      />
                    </label>

                    <label>
                      Materials Declaration
                      <input
                        required
                        value={listingForm.materialsDeclaration}
                        onChange={(event) =>
                          setListingForm((prev) => ({
                            ...prev,
                            materialsDeclaration: event.target.value,
                          }))
                        }
                        placeholder="Maple shell, steel jingles, hide head"
                      />
                    </label>

                    <label>
                      CITES Permit Number
                      <input
                        value={listingForm.citesPermitNumber}
                        onChange={(event) =>
                          setListingForm((prev) => ({
                            ...prev,
                            citesPermitNumber: event.target.value,
                          }))
                        }
                      />
                    </label>

                    <label>
                      Duty Handling
                      <select
                        value={listingForm.dutyPaymentTerm}
                        onChange={(event) =>
                          setListingForm((prev) => ({
                            ...prev,
                            dutyPaymentTerm: event.target.value as DutyPaymentTerm,
                          }))
                        }
                      >
                        <option value="dap">DAP / recipient pays import charges</option>
                      </select>
                    </label>
                  </div>

                  <label className="shipping-customs-copy">
                    Customs Description
                    <textarea
                      required
                      rows={2}
                      value={listingForm.customsDescription}
                      onChange={(event) =>
                        setListingForm((prev) => ({
                          ...prev,
                          customsDescription: event.target.value,
                        }))
                      }
                      placeholder="Handmade wooden cajon percussion instrument"
                    />
                  </label>

                  <div className="shipping-toggle-grid">
                    <label className="toggle-row">
                      <input
                        type="checkbox"
                        checked={listingForm.fragile}
                        onChange={(event) =>
                          setListingForm((prev) => ({ ...prev, fragile: event.target.checked }))
                        }
                      />
                      Fragile packing
                    </label>

                    <label className="toggle-row">
                      <input
                        type="checkbox"
                        checked={listingForm.insuranceRequested}
                        onChange={(event) =>
                          setListingForm((prev) => ({
                            ...prev,
                            insuranceRequested: event.target.checked,
                          }))
                        }
                      />
                      Insurance requested
                    </label>

                    <label className="toggle-row">
                      <input
                        type="checkbox"
                        checked={listingForm.containsEndangeredMaterials}
                        onChange={(event) =>
                          setListingForm((prev) => ({
                            ...prev,
                            containsEndangeredMaterials: event.target.checked,
                          }))
                        }
                      />
                      Endangered or restricted material
                    </label>

                    <label className="toggle-row">
                      <input
                        type="checkbox"
                        checked={listingForm.oversized}
                        onChange={(event) =>
                          setListingForm((prev) => ({ ...prev, oversized: event.target.checked }))
                        }
                      />
                      Oversized or crated
                    </label>

                    <label className="toggle-row">
                      <input
                        type="checkbox"
                        checked={listingForm.measurementsConfirmed}
                        onChange={(event) =>
                          setListingForm((prev) => ({
                            ...prev,
                            measurementsConfirmed: event.target.checked,
                          }))
                        }
                      />
                      Packed measurements verified
                    </label>
                  </div>
                </fieldset>

                <label className="full-width-field">
                  Description
                  <textarea
                    required
                    rows={3}
                    value={listingForm.description}
                    onChange={(event) =>
                      setListingForm((prev) => ({ ...prev, description: event.target.value }))
                    }
                  />
                </label>

                <button type="submit" className="primary-button">
                  Publish Listing
                </button>
              </form>

              {listingMessage ? <p className="status-message">{listingMessage}</p> : null}

              {myListings.length > 0 ? (
                <div className="mini-listings-grid">
                  {myListings.map((listing) => (
                    <article key={listing.id} className="mini-listing-card">
                      <h4>{listing.title}</h4>
                      <p>{listing.instrumentType}</p>
                      <p>${listing.priceUsd.toFixed(2)}</p>
                    </article>
                  ))}
                </div>
              ) : null}
            </section>
            </>
          ) : (
            <section className="form-card">
              <h2>Your order tracking</h2>
              {buyerOrders.length === 0 ? (
                <p className="muted-text">No orders yet. Place an order from the cart page.</p>
              ) : (
                <div className="buyer-order-grid">
                  {buyerOrders.map((order) => (
                    <article key={order.id} className="buyer-order-card">
                      <h3>Order {order.id.slice(0, 8)}</h3>
                      <p>Placed: {order.createdAt}</p>
                      <p>Status: {order.status}</p>
                      {order.importCostUsd > 0 ? (
                        <p>Import cost: ${order.importCostUsd.toFixed(2)}</p>
                      ) : null}
                      <p>Total: ${order.totalUsd.toFixed(2)}</p>
                      {order.shipments.length === 0 ? (
                        <p className="muted-text">No shipment records yet.</p>
                      ) : (
                        <div className="mini-listings-grid">
                          {order.shipments.map((shipment) => (
                            <article key={shipment.id} className="mini-listing-card">
                              <p>Shipment: {shipment.id.slice(0, 8)}</p>
                              <p>Status: {shipment.status}</p>
                              {shipment.shippingProfile ? (
                                <p>
                                  Label:{" "}
                                  {shipment.shippingProfile.preferredShippingProvider.toUpperCase()} /{" "}
                                  {shipment.shippingProfile.dutyPaymentTerm.toUpperCase()}
                                </p>
                              ) : null}
                              <p>
                                Carrier: {shipment.carrier ?? "Pending vendor confirmation"}
                              </p>
                              {shipment.selectedRateProvider ? (
                                <p>
                                  Selected rate: {shipment.selectedRateProvider.toUpperCase()} /{" "}
                                  {shipment.selectedRateCarrier ?? "Carrier"} /{" "}
                                  {shipment.selectedRateService ?? "Service"}
                                  {typeof shipment.selectedRateAmount === "number"
                                    ? ` / ${shipment.selectedRateCurrency ?? "USD"} ${shipment.selectedRateAmount.toFixed(2)}`
                                    : ""}
                                </p>
                              ) : null}
                              {typeof shipment.estimatedImportTotalUsd === "number" ? (
                                <p>
                                  Import estimate: {shipment.estimatedImportCurrency ?? "USD"}{" "}
                                  {shipment.estimatedImportTotalUsd.toFixed(2)}
                                </p>
                              ) : null}
                              <p>
                                Tracking: {shipment.trackingNumber ?? "Will appear after vendor confirms"}
                              </p>
                              <div className="label-link-row">
                                {shipment.trackingUrl ? (
                                  <a href={shipment.trackingUrl} target="_blank" rel="noreferrer">
                                    Tracking Page
                                  </a>
                                ) : null}
                                {shipment.labelUrl ? (
                                  <a href={shipment.labelUrl} target="_blank" rel="noreferrer">
                                    Label PDF
                                  </a>
                                ) : null}
                                {shipment.commercialInvoiceUrl ? (
                                  <a
                                    href={shipment.commercialInvoiceUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    Commercial Invoice
                                  </a>
                                ) : null}
                              </div>
                            </article>
                          ))}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {message ? <p className="status-message">{message}</p> : null}
    </section>
  );
}
