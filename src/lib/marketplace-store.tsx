"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  instrumentCatalog,
  marketplaceListings,
  marketplaceVendors,
} from "@/lib/marketplace-data";
import { validateCarrierShippingProfile } from "@/lib/shipping";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  buildCommunityVendors,
  type ProfileRow,
  type ShipmentRow,
  shipmentRowToShippingOrder,
  type VendorShipFromAddressRow,
  vendorShipFromRowToAddress,
  type VendorListingRow,
  vendorListingRowToListing,
} from "@/lib/supabase/mappers";
import { LogisticsRateSelection } from "@/types/logistics";
import {
  AccountProfile,
  BuyerOrder,
  CartLine,
  Listing,
  ShippingOrder,
  Vendor,
  VendorListingInput,
  VendorShipFromAddress,
} from "@/types/marketplace";

const CART_STORAGE_KEY = "soundsource-cart-v3";
const VENDOR_PROFILE_IMAGE_BUCKET = "vendor-profile-images";
const ORDER_SHIPMENT_SELECT =
  "id,order_id,vendor_slug,listing_id,listing_title,buyer_name,buyer_email,destination_street_address,destination_address_line2,destination_city,destination_region,destination_postal_code,destination_phone,destination_country_slug,package_weight_lb,package_length_in,package_width_in,package_height_in,origin_country_slug,hs_code,customs_description,materials_declaration,contains_endangered_materials,cites_permit_number,declared_value_usd,fragile,insurance_requested,insurance_value_usd,oversized,duty_payment_term,preferred_shipping_provider,quantity,status,carrier,tracking_number,selected_rate_id,selected_rate_provider,selected_rate_carrier,selected_rate_service,selected_rate_amount,selected_rate_currency,estimated_duties_usd,estimated_taxes_usd,estimated_fees_usd,estimated_import_total_usd,estimated_import_currency,shipping_provider,shipping_service,label_url,tracking_url,commercial_invoice_url,external_shipment_id,external_status,updated_at";

type ActionResult = {
  ok: boolean;
  message: string;
  orderId?: string;
  paymentUrl?: string;
};

type ConfirmShipmentOptions = {
  shippingProvider?: string;
  shippingService?: string;
  labelUrl?: string;
  trackingUrl?: string;
  commercialInvoiceUrl?: string;
  externalShipmentId?: string;
};

type MarketplaceContextValue = {
  cart: CartLine[];
  account: AccountProfile | null;
  authReady: boolean;
  supabaseConfigured: boolean;
  vendorListings: Listing[];
  communityVendors: Vendor[];
  shippingOrders: ShippingOrder[];
  vendorShipFromAddresses: VendorShipFromAddress[];
  buyerOrders: BuyerOrder[];
  allListings: Listing[];
  allVendors: Vendor[];
  allInstrumentTypes: string[];
  addToCart: (listingId: string) => void;
  updateCartQuantity: (listingId: string, quantity: number) => void;
  removeFromCart: (listingId: string) => void;
  clearCart: () => void;
  registerAccount: (profile: AccountProfile, password: string) => Promise<ActionResult>;
  loginAccount: (email: string, password: string) => Promise<ActionResult>;
  logoutAccount: () => Promise<void>;
  saveAccount: (profile: AccountProfile) => Promise<ActionResult>;
  uploadVendorProfileImage: (file: File) => Promise<ActionResult & { imageUrl?: string }>;
  addVendorListing: (input: VendorListingInput) => Promise<Listing | null>;
  checkoutCart: (
    selectedRates?: LogisticsRateSelection[],
    policyAccepted?: boolean,
  ) => Promise<ActionResult>;
  getListingById: (listingId: string) => Listing | undefined;
  getVendorById: (vendorId: string) => Vendor | undefined;
  loadVendorShipments: () => Promise<void>;
  loadVendorShipFromAddresses: () => Promise<void>;
  saveVendorShipFromAddress: (address: VendorShipFromAddress) => Promise<ActionResult>;
  loadBuyerOrders: () => Promise<void>;
  confirmShipment: (
    orderId: string,
    carrier: string,
    trackingNumber: string,
    options?: ConfirmShipmentOptions,
  ) => Promise<boolean>;
  refreshMarketplace: () => Promise<void>;
};

const MarketplaceContext = createContext<MarketplaceContextValue | null>(null);

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function deriveVendorSlug(profile: AccountProfile): string {
  if (profile.vendorSlug && profile.vendorSlug.trim()) {
    return slugify(profile.vendorSlug);
  }

  return `${slugify(profile.name)}-atelier`;
}

function profileRowToAccount(row: ProfileRow, email: string): AccountProfile {
  return {
    name: row.name,
    email,
    phone: row.phone ?? "",
    role: row.role,
    countrySlug: row.country_slug,
    streetAddress: row.street_address,
    addressLine2: row.address_line2 ?? undefined,
    city: row.city,
    region: row.region ?? "",
    postalCode: row.postal_code,
    vendorSlug: row.vendor_slug ?? undefined,
    avatarUrl: row.avatar_url ?? undefined,
  };
}

function toProfileUpsert(profile: AccountProfile, userId: string) {
  return {
    user_id: userId,
    name: profile.name,
    role: profile.role,
    phone: profile.phone,
    country_slug: profile.countrySlug,
    street_address: profile.streetAddress,
    address_line2: profile.addressLine2 ?? "",
    city: profile.city,
    region: profile.region,
    postal_code: profile.postalCode,
    vendor_slug: profile.role === "vendor" ? deriveVendorSlug(profile) : null,
    avatar_url: profile.role === "vendor" ? profile.avatarUrl ?? null : null,
  };
}

function profileImageExtension(file: File): string {
  const byType = file.type.split("/")[1];
  if (byType === "jpeg") {
    return "jpg";
  }

  return byType || "jpg";
}

export function MarketplaceProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<CartLine[]>([]);
  const [account, setAccount] = useState<AccountProfile | null>(null);
  const [vendorListings, setVendorListings] = useState<Listing[]>([]);
  const [communityVendors, setCommunityVendors] = useState<Vendor[]>([]);
  const [shippingOrders, setShippingOrders] = useState<ShippingOrder[]>([]);
  const [vendorShipFromAddresses, setVendorShipFromAddresses] = useState<VendorShipFromAddress[]>([]);
  const [buyerOrders, setBuyerOrders] = useState<BuyerOrder[]>([]);
  const [authReady, setAuthReady] = useState(false);

  const supabase = getSupabaseBrowserClient();
  const supabaseConfigured = Boolean(supabase);

  const allListings = useMemo(() => {
    return [...marketplaceListings, ...vendorListings];
  }, [vendorListings]);

  const allVendors = useMemo(() => {
    return [...marketplaceVendors, ...communityVendors];
  }, [communityVendors]);

  const allInstrumentTypes = useMemo(() => {
    const set = new Set<string>(instrumentCatalog);
    for (const listing of allListings) {
      set.add(listing.instrumentType);
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [allListings]);

  const loadPublicVendorListings = useCallback(async () => {
    if (!supabase) {
      setVendorListings([]);
      setCommunityVendors([]);
      return;
    }

    const { data, error } = await supabase
      .from("vendor_listings")
      .select("*")
      .eq("listing_status", "published")
      .order("created_at", { ascending: false });

    if (error || !data) {
      setVendorListings([]);
      setCommunityVendors([]);
      return;
    }

    const rows = data as VendorListingRow[];
    setVendorListings(rows.map(vendorListingRowToListing));
    setCommunityVendors(buildCommunityVendors(rows));
  }, [supabase]);

  const loadVendorShipments = useCallback(async () => {
    if (!supabase || !account || account.role !== "vendor") {
      setShippingOrders([]);
      return;
    }

    const vendorSlug = deriveVendorSlug(account);
    const { data, error } = await supabase
      .from("shipments")
      .select("*,orders(status)")
      .eq("vendor_slug", vendorSlug)
      .order("created_at", { ascending: false });

    if (error || !data) {
      setShippingOrders([]);
      return;
    }

    setShippingOrders((data as ShipmentRow[]).map(shipmentRowToShippingOrder));
  }, [account, supabase]);

  const loadVendorShipFromAddresses = useCallback(async () => {
    if (!supabase || !account || account.role !== "vendor") {
      setVendorShipFromAddresses([]);
      return;
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.access_token) {
      setVendorShipFromAddresses([]);
      return;
    }

    const response = await fetch("/api/vendor/ship-from", {
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
    });
    const payload = (await response.json()) as {
      ok: boolean;
      addresses?: VendorShipFromAddressRow[];
    };

    setVendorShipFromAddresses(
      payload.ok ? (payload.addresses ?? []).map(vendorShipFromRowToAddress) : [],
    );
  }, [account, supabase]);

  const loadBuyerOrders = useCallback(async () => {
    if (!supabase || !account) {
      setBuyerOrders([]);
      return;
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.user) {
      setBuyerOrders([]);
      return;
    }

    const { data, error } = await supabase
      .from("orders")
      .select(`id,total_usd,import_cost_usd,status,created_at,shipments(${ORDER_SHIPMENT_SELECT})`)
      .eq("buyer_id", session.user.id)
      .order("created_at", { ascending: false });

    if (error || !data) {
      setBuyerOrders([]);
      return;
    }

    const mappedOrders = data.map((row) => ({
      id: row.id as string,
      totalUsd: Number(row.total_usd ?? 0),
      importCostUsd: Number(row.import_cost_usd ?? 0),
      status: (row.status as BuyerOrder["status"]) ?? "pending",
      createdAt: String(row.created_at ?? "").slice(0, 10),
      shipments: ((row.shipments as ShipmentRow[] | null) ?? []).map(shipmentRowToShippingOrder),
    }));

    setBuyerOrders(mappedOrders);
  }, [account, supabase]);

  const refreshMarketplace = useCallback(async () => {
    if (!supabase) {
      setAuthReady(true);
      setAccount(null);
      setShippingOrders([]);
      setVendorShipFromAddresses([]);
      setBuyerOrders([]);
      setVendorListings([]);
      setCommunityVendors([]);
      return;
    }

    await loadPublicVendorListings();

    const { data: sessionData } = await supabase.auth.getSession();
    const session = sessionData.session;

    if (!session?.user) {
      setAccount(null);
      setShippingOrders([]);
      setVendorShipFromAddresses([]);
      setBuyerOrders([]);
      setAuthReady(true);
      return;
    }

    const { data: profileRow, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("user_id", session.user.id)
      .maybeSingle();

    if (error || !profileRow) {
      setAccount(null);
      setShippingOrders([]);
      setVendorShipFromAddresses([]);
      setBuyerOrders([]);
      setAuthReady(true);
      return;
    }

    const nextAccount = profileRowToAccount(profileRow as ProfileRow, session.user.email ?? "");
    setAccount(nextAccount);

    if (nextAccount.role === "vendor") {
      const vendorSlug = deriveVendorSlug(nextAccount);
      const { data: shipmentRows } = await supabase
        .from("shipments")
        .select("*,orders(status)")
        .eq("vendor_slug", vendorSlug)
        .order("created_at", { ascending: false });
      const { data: shipFromRows } = await supabase
        .from("vendor_ship_from_addresses")
        .select("*")
        .eq("vendor_slug", vendorSlug)
        .order("is_default", { ascending: false })
        .order("updated_at", { ascending: false });

      setShippingOrders(((shipmentRows ?? []) as ShipmentRow[]).map(shipmentRowToShippingOrder));
      setVendorShipFromAddresses(
        ((shipFromRows ?? []) as VendorShipFromAddressRow[]).map(vendorShipFromRowToAddress),
      );
      setBuyerOrders([]);
    } else {
      setShippingOrders([]);
      setVendorShipFromAddresses([]);
      const { data: orderRows } = await supabase
        .from("orders")
        .select(`id,total_usd,import_cost_usd,status,created_at,shipments(${ORDER_SHIPMENT_SELECT})`)
        .eq("buyer_id", session.user.id)
        .order("created_at", { ascending: false });

      const mappedOrders = ((orderRows ?? []) as Array<{
        id: string;
        total_usd: number;
        import_cost_usd: number;
        status: BuyerOrder["status"];
        created_at: string;
        shipments: ShipmentRow[] | null;
      }>).map((row) => ({
        id: row.id,
        totalUsd: Number(row.total_usd),
        importCostUsd: Number(row.import_cost_usd ?? 0),
        status: row.status,
        createdAt: row.created_at.slice(0, 10),
        shipments: (row.shipments ?? []).map(shipmentRowToShippingOrder),
      }));

      setBuyerOrders(mappedOrders);
    }

    setAuthReady(true);
  }, [loadPublicVendorListings, supabase]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(CART_STORAGE_KEY);
      if (!raw) {
        setCart([]);
      } else {
        setCart(JSON.parse(raw) as CartLine[]);
      }
    } catch {
      setCart([]);
    }

    void refreshMarketplace();

    if (!supabase) {
      return;
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      void refreshMarketplace();
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [refreshMarketplace, supabase]);

  useEffect(() => {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  }, [cart]);

  const addToCart = useCallback((listingId: string) => {
    setCart((prev) => {
      const existing = prev.find((line) => line.listingId === listingId);
      if (existing) {
        return prev.map((line) =>
          line.listingId === listingId ? { ...line, quantity: line.quantity + 1 } : line,
        );
      }

      return [...prev, { listingId, quantity: 1 }];
    });
  }, []);

  const updateCartQuantity = useCallback((listingId: string, quantity: number) => {
    setCart((prev) => {
      if (quantity <= 0) {
        return prev.filter((line) => line.listingId !== listingId);
      }

      return prev.map((line) => (line.listingId === listingId ? { ...line, quantity } : line));
    });
  }, []);

  const removeFromCart = useCallback((listingId: string) => {
    setCart((prev) => prev.filter((line) => line.listingId !== listingId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const registerAccount = useCallback(
    async (profile: AccountProfile, password: string): Promise<ActionResult> => {
      if (!supabase) {
        return {
          ok: false,
          message: "Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
        };
      }

      const { data, error } = await supabase.auth.signUp({
        email: profile.email,
        password,
        options: {
          data: {
            display_name: profile.name,
          },
        },
      });

      if (error) {
        return { ok: false, message: error.message };
      }

      if (!data.user) {
        return { ok: false, message: "Could not create account." };
      }

      let userId = data.user.id;

      if (!data.session) {
        const signInResult = await supabase.auth.signInWithPassword({
          email: profile.email,
          password,
        });

        if (signInResult.error || !signInResult.data.user) {
          return {
            ok: true,
            message:
              "Account created. Confirm your email in Supabase, then sign in to finish profile setup.",
          };
        }

        userId = signInResult.data.user.id;
      }

      const { error: profileError } = await supabase
        .from("profiles")
        .upsert(toProfileUpsert(profile, userId), { onConflict: "user_id" });

      if (profileError) {
        return { ok: false, message: profileError.message };
      }

      await refreshMarketplace();

      return {
        ok: true,
        message: "Account created and signed in.",
      };
    },
    [refreshMarketplace, supabase],
  );

  const loginAccount = useCallback(
    async (email: string, password: string): Promise<ActionResult> => {
      if (!supabase) {
        return {
          ok: false,
          message: "Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
        };
      }

      const { error } = await supabase.auth.signInWithPassword({ email, password });

      if (error) {
        return { ok: false, message: error.message };
      }

      await refreshMarketplace();
      return { ok: true, message: "Signed in." };
    },
    [refreshMarketplace, supabase],
  );

  const logoutAccount = useCallback(async () => {
    if (!supabase) {
      return;
    }

    await supabase.auth.signOut();
    await refreshMarketplace();
  }, [refreshMarketplace, supabase]);

  const saveAccount = useCallback(
    async (profile: AccountProfile): Promise<ActionResult> => {
      if (!supabase) {
        return {
          ok: false,
          message: "Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
        };
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.user) {
        return { ok: false, message: "Sign in before updating your profile." };
      }

      const { error } = await supabase
        .from("profiles")
        .upsert(toProfileUpsert(profile, session.user.id), { onConflict: "user_id" });

      if (error) {
        return { ok: false, message: error.message };
      }

      if (profile.role === "vendor") {
        const { error: listingError } = await supabase
          .from("vendor_listings")
          .update({
            vendor_display_name: profile.name,
            vendor_slug: deriveVendorSlug(profile),
            country_slug: profile.countrySlug,
            vendor_avatar_url: profile.avatarUrl ?? null,
          })
          .eq("user_id", session.user.id);

        if (listingError) {
          return { ok: false, message: listingError.message };
        }
      }

      await refreshMarketplace();
      return { ok: true, message: "Profile saved." };
    },
    [refreshMarketplace, supabase],
  );

  const uploadVendorProfileImage = useCallback(
    async (file: File): Promise<ActionResult & { imageUrl?: string }> => {
      if (!supabase || !account || account.role !== "vendor") {
        return { ok: false, message: "Sign in as a vendor before uploading a profile photo." };
      }

      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        return { ok: false, message: "Use a JPG, PNG, or WebP image." };
      }

      if (file.size > 2 * 1024 * 1024) {
        return { ok: false, message: "Profile photo must be under 2 MB." };
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.user) {
        return { ok: false, message: "Sign in before uploading a profile photo." };
      }

      const extension = profileImageExtension(file);
      const path = `${session.user.id}/profile.${extension}`;
      const { error: uploadError } = await supabase.storage
        .from(VENDOR_PROFILE_IMAGE_BUCKET)
        .upload(path, file, {
          cacheControl: "3600",
          contentType: file.type,
          upsert: true,
        });

      if (uploadError) {
        return { ok: false, message: uploadError.message };
      }

      const { data } = supabase.storage.from(VENDOR_PROFILE_IMAGE_BUCKET).getPublicUrl(path);
      const imageUrl = `${data.publicUrl}?v=${Date.now()}`;
      const nextProfile = { ...account, avatarUrl: imageUrl };
      const saved = await saveAccount(nextProfile);

      if (!saved.ok) {
        return saved;
      }

      return { ok: true, message: "Profile photo saved.", imageUrl };
    },
    [account, saveAccount, supabase],
  );

  const addVendorListing = useCallback(
    async (input: VendorListingInput): Promise<Listing | null> => {
      if (!supabase || !account || account.role !== "vendor") {
        return null;
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.user) {
        return null;
      }

      if (validateCarrierShippingProfile(input.shippingProfile).length > 0) {
        return null;
      }

      const payload = {
        user_id: session.user.id,
        vendor_display_name: account.name,
        vendor_slug: deriveVendorSlug(account),
        vendor_avatar_url: account.avatarUrl ?? null,
        country_slug: account.countrySlug,
        title: input.title,
        instrument_type: input.instrumentType,
        size: input.size,
        price_usd: Math.round(input.priceUsd),
        material: input.material,
        finish: input.finish,
        description: input.description,
        image:
          input.image?.trim() ||
          `https://dummyimage.com/640x420/111/efefef&text=${encodeURIComponent(input.title)}`,
        in_stock: input.inStock,
        package_weight_lb: input.shippingProfile.weightLb,
        package_length_in: input.shippingProfile.lengthIn,
        package_width_in: input.shippingProfile.widthIn,
        package_height_in: input.shippingProfile.heightIn,
        origin_country_slug: input.shippingProfile.originCountrySlug,
        hs_code: input.shippingProfile.hsCode,
        customs_description: input.shippingProfile.customsDescription,
        materials_declaration: input.shippingProfile.materialsDeclaration,
        contains_endangered_materials: input.shippingProfile.containsEndangeredMaterials,
        cites_permit_number: input.shippingProfile.citesPermitNumber ?? "",
        declared_value_usd: Math.round(input.shippingProfile.declaredValueUsd),
        fragile: input.shippingProfile.fragile,
        insurance_requested: input.shippingProfile.insuranceRequested,
        insurance_value_usd: input.shippingProfile.insuranceValueUsd
          ? Math.round(input.shippingProfile.insuranceValueUsd)
          : null,
        oversized: input.shippingProfile.oversized,
        duty_payment_term: input.shippingProfile.dutyPaymentTerm,
        preferred_shipping_provider: input.shippingProfile.preferredShippingProvider,
        listing_status: input.status ?? "published",
      };

      const { data, error } = await supabase
        .from("vendor_listings")
        .insert(payload)
        .select("*")
        .single();

      if (error || !data) {
        return null;
      }

      await refreshMarketplace();
      return vendorListingRowToListing(data as VendorListingRow);
    },
    [account, refreshMarketplace, supabase],
  );

  const saveVendorShipFromAddress = useCallback(
    async (address: VendorShipFromAddress): Promise<ActionResult> => {
      if (!supabase || !account || account.role !== "vendor") {
        return { ok: false, message: "Sign in as a vendor before saving a ship-from address." };
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        return { ok: false, message: "Sign in before saving a ship-from address." };
      }

      const response = await fetch("/api/vendor/ship-from", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(address),
      });
      const payload = (await response.json()) as ActionResult;

      if (!response.ok || !payload.ok) {
        return { ok: false, message: payload.message || "Unable to save ship-from address." };
      }

      await loadVendorShipFromAddresses();
      return payload;
    },
    [account, loadVendorShipFromAddresses, supabase],
  );

  const getListingById = useCallback(
    (listingId: string) => allListings.find((listing) => listing.id === listingId),
    [allListings],
  );

  const getVendorById = useCallback(
    (vendorId: string) => allVendors.find((vendor) => vendor.id === vendorId),
    [allVendors],
  );

  const checkoutCart = useCallback(async (
    selectedRates: LogisticsRateSelection[] = [],
    policyAccepted = false,
  ): Promise<ActionResult> => {
    if (!supabase) {
      return {
        ok: false,
        message: "Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
      };
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.user || !account) {
      return { ok: false, message: "Create and sign in to an account before checkout." };
    }

    const response = await fetch("/api/checkout", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        lines: cart,
        selectedRates,
        policyAccepted,
      }),
    });
    const payload = (await response.json()) as ActionResult;

    if (!response.ok || !payload.ok) {
      return {
        ok: false,
        message: payload.message || "Checkout failed.",
      };
    }

    setCart([]);
    if (account.role === "vendor") {
      await loadVendorShipments();
    } else {
      await loadBuyerOrders();
    }

    if (payload.paymentUrl) {
      window.location.assign(payload.paymentUrl);
    }

    return {
      ok: true,
      message: payload.message,
      orderId: payload.orderId,
      paymentUrl: payload.paymentUrl,
    };
  }, [account, cart, loadBuyerOrders, loadVendorShipments, supabase]);

  const confirmShipment = useCallback(
    async (
      orderId: string,
      carrier: string,
      trackingNumber: string,
      options: ConfirmShipmentOptions = {},
    ): Promise<boolean> => {
      if (!supabase || !account || account.role !== "vendor") {
        return false;
      }

      const vendorSlug = deriveVendorSlug(account);

      const { error } = await supabase
        .from("shipments")
        .update({
          status: "shipped",
          carrier,
          tracking_number: trackingNumber,
          shipping_provider: options.shippingProvider ?? null,
          shipping_service: options.shippingService ?? null,
          label_url: options.labelUrl ?? null,
          tracking_url: options.trackingUrl ?? null,
          commercial_invoice_url: options.commercialInvoiceUrl ?? null,
          external_shipment_id: options.externalShipmentId ?? null,
        })
        .eq("id", orderId)
        .eq("vendor_slug", vendorSlug);

      if (error) {
        return false;
      }

      await loadVendorShipments();
      return true;
    },
    [account, loadVendorShipments, supabase],
  );

  const value: MarketplaceContextValue = {
    cart,
    account,
    authReady,
    supabaseConfigured,
    vendorListings,
    communityVendors,
    shippingOrders,
    vendorShipFromAddresses,
    buyerOrders,
    allListings,
    allVendors,
    allInstrumentTypes,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    registerAccount,
    loginAccount,
    logoutAccount,
    saveAccount,
    uploadVendorProfileImage,
    addVendorListing,
    checkoutCart,
    getListingById,
    getVendorById,
    loadVendorShipments,
    loadVendorShipFromAddresses,
    saveVendorShipFromAddress,
    loadBuyerOrders,
    confirmShipment,
    refreshMarketplace,
  };

  return <MarketplaceContext.Provider value={value}>{children}</MarketplaceContext.Provider>;
}

export function useMarketplace(): MarketplaceContextValue {
  const context = useContext(MarketplaceContext);
  if (!context) {
    throw new Error("useMarketplace must be used inside MarketplaceProvider");
  }

  return context;
}
