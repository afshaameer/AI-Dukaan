import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { supabase } from "./supabase";
import "./style.css";

const CATEGORIES = [
  "Chatbots & assistants", "Image generation", "Video creation", "Voice & music",
  "Coding & development", "Web development", "Education", "Marketing & social",
  "SEO", "Automation", "Productivity", "Research"
];

const EMPTY_TOOL = {
  name: "", company: "", developer: "", category: CATEGORIES[0], description: "",
  features: "", limitations: "", pricing_model: "Freemium", starting_price: "",
  currency: "USD", official_url: "", pricing_url: "", pricing_notes: "",
  source_name: "", source_url: "", research_notes: "", is_featured: false
};

const EMPTY_MODEL = {
  name: "", developer: "", model_type: "LLM", description: "", release_date: "",
  context_window: "", modalities: "Text", open_weights: false, license: "",
  access_type: "API", pricing_information: "", official_url: "",
  documentation_url: "", pricing_url: "", status: "draft"
};

function safeUrl(value) {
  try {
    const u = new URL(value);
    return ["http:", "https:"].includes(u.protocol) ? u.href : "";
  } catch { return ""; }
}

function splitLines(value) {
  return Array.isArray(value) ? value : String(value || "").split(/\r?\n|;/).map(x => x.trim()).filter(Boolean);
}

function App() {
  const [tools, setTools] = useState([]);
  const [draftTools, setDraftTools] = useState([]);
  const [models, setModels] = useState([]);
  const [modelQuery, setModelQuery] = useState("");
  const [modelDeveloper, setModelDeveloper] = useState("All developers");
  const [sources, setSources] = useState({});
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All categories");
  const [pricing, setPricing] = useState("Any pricing");
  const [sortBy, setSortBy] = useState("name-asc");
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [favorites, setFavorites] = useState([]);
  const [compare, setCompare] = useState([]);
  const [tab, setTab] = useState("discover");
  const [selectedTool, setSelectedTool] = useState(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState("signin");
  const [forgotMode, setForgotMode] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [toolForm, setToolForm] = useState(EMPTY_TOOL);
  const [modelForm, setModelForm] = useState(EMPTY_MODEL);
  const [editingId, setEditingId] = useState(null);
  const [editingModelId, setEditingModelId] = useState(null);
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState({ name: "", email: "", topic: "Suggest a tool", message: "" });
  const [importFile, setImportFile] = useState(null);
  const [importRows, setImportRows] = useState([]);
  const [importErrors, setImportErrors] = useState([]);
  const [importMessage, setImportMessage] = useState("");
  const [importing, setImporting] = useState(false);
  const [finderNeed, setFinderNeed] = useState("");
  const [finderBudget, setFinderBudget] = useState("Any budget");
  const [finderCategory, setFinderCategory] = useState("Any category");
  const [finderResults, setFinderResults] = useState([]);

  const isAdmin = profile?.role === "admin";

  useEffect(() => {
    if (!supabase) return;
    refreshPublicData();
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      setProfile(null);
      if (event === "PASSWORD_RECOVERY") {
        setRecoveryMode(true); setForgotMode(false); setAuthOpen(true);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!user || !supabase) { setProfile(null); setFavorites([]); setDraftTools([]); return; }
    loadProfile();
    loadFavorites();
  }, [user]);

  useEffect(() => {
    if (isAdmin) { loadDraftTools(); }
    else setDraftTools([]);
  }, [profile]);

  async function refreshPublicData() {
    await Promise.all([loadTools(), loadModels()]);
  }

  async function loadTools() {
    if (!supabase) return;
    const { data, error } = await supabase.from("tools").select("*").eq("is_published", true).order("name");
    if (error) setMessage(error.message);
    else {
      setTools(data || []);
      if (selectedTool) setSelectedTool((data || []).find(t => t.id === selectedTool.id) || null);
    }
  }

  async function loadDraftTools() {
    const { data, error } = await supabase.from("tools").select("*").eq("is_published", false).order("created_at", { ascending: false });
    if (error) setMessage(error.message); else setDraftTools(data || []);
  }

  async function loadModels() {
    const { data, error } = await supabase.from("ai_models").select("*").eq("status", "published").order("name");
    if (!error) setModels(data || []);
  }

  async function loadProfile() {
    const { data, error } = await supabase.from("profiles").select("role, display_name").eq("id", user.id).maybeSingle();
    if (error) setMessage(error.message); else setProfile(data);
  }

  async function loadFavorites() {
    const { data, error } = await supabase.from("favorites").select("tool_id").eq("user_id", user.id);
    if (!error) setFavorites((data || []).map(x => x.tool_id));
  }

  async function loadSources(toolId) {
    const { data, error } = await supabase.from("tool_sources").select("*").eq("tool_id", toolId).order("checked_at", { ascending: false });
    if (!error) setSources(prev => ({ ...prev, [toolId]: data || [] }));
  }

  function toggleCompare(id) {
    setCompare(prev => {
      if (prev.includes(id)) return prev.filter(x => x !== id);
      if (prev.length >= 3) { setMessage("Compare up to three tools at a time."); return prev; }
      return [...prev, id];
    });
  }

  async function toggleFavorite(id) {
    if (!user) { setAuthOpen(true); return; }
    if (favorites.includes(id)) {
      const { error } = await supabase.from("favorites").delete().eq("tool_id", id).eq("user_id", user.id);
      if (!error) setFavorites(prev => prev.filter(x => x !== id)); else setMessage(error.message);
    } else {
      const { error } = await supabase.from("favorites").insert({ tool_id: id, user_id: user.id });
      if (!error) setFavorites(prev => [...prev, id]); else setMessage(error.message);
    }
  }

  async function signIn(e) {
    e.preventDefault(); setMessage("");
    const result = authMode === "signup"
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password });
    setMessage(result.error ? result.error.message : (authMode === "signup" ? "Account created. Check your email if confirmation is enabled." : "Signed in."));
    if (!result.error && authMode === "signin") setAuthOpen(false);
  }

  async function sendPasswordReset(e) {
    e.preventDefault();
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
    setMessage(error ? error.message : "Password recovery email sent. Check your inbox.");
    if (!error) setForgotMode(false);
  }

  async function updatePassword(e) {
    e.preventDefault();
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setMessage(error ? error.message : "Password updated successfully.");
    if (!error) { setRecoveryMode(false); setForgotMode(false); setAuthOpen(false); setNewPassword(""); }
  }

  async function signOut() {
    await supabase.auth.signOut();
    setTab("discover"); setSelectedTool(null);
  }

  async function saveTool(e) {
    e.preventDefault();
    if (!isAdmin) return setMessage("Administrator access required.");
    const payload = {
      name: toolForm.name.trim(), company: toolForm.company.trim(),
      developer: toolForm.developer.trim() || null, category: toolForm.category,
      description: toolForm.description.trim(), features: splitLines(toolForm.features),
      limitations: splitLines(toolForm.limitations), pricing_model: toolForm.pricing_model,
      starting_price: toolForm.starting_price === "" ? null : Number(toolForm.starting_price),
      currency: toolForm.currency || "USD", official_url: safeUrl(toolForm.official_url),
      pricing_url: safeUrl(toolForm.pricing_url) || null, pricing_notes: toolForm.pricing_notes.trim() || null,
      research_notes: toolForm.research_notes.trim() || null, is_featured: !!toolForm.is_featured,
      slug: toolForm.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
      updated_at: new Date().toISOString()
    };
    if (!payload.official_url) return setMessage("Enter a valid official website URL.");
    const result = editingId
      ? await supabase.from("tools").update(payload).eq("id", editingId).select("id").single()
      : await supabase.from("tools").insert({ ...payload, is_published: false }).select("id").single();
    if (result.error) return setMessage(result.error.message);
    const toolId = editingId || result.data?.id;
    if (toolForm.source_url.trim() && toolId) {
      const sourceUrl = safeUrl(toolForm.source_url);
      if (!sourceUrl) return setMessage("Tool saved, but the source URL is invalid.");
      const { error } = await supabase.from("tool_sources").insert({
        tool_id: toolId, source_name: toolForm.source_name.trim() || "Research source",
        source_type: "official", source_url: sourceUrl, notes: "Added by admin during listing review.", is_primary: true
      });
      if (error) setMessage("Tool saved, but source could not be added: " + error.message);
    }
    setMessage(editingId ? "Listing updated." : "Listing saved as a draft. Review and verify it before publishing.");
    setToolForm(EMPTY_TOOL); setEditingId(null);
    await Promise.all([loadTools(), loadDraftTools()]);
  }

  function editTool(t) {
    setEditingId(t.id);
    setToolForm({
      ...EMPTY_TOOL, name: t.name || "", company: t.company || "", developer: t.developer || "",
      category: t.category || CATEGORIES[0], description: t.description || "",
      features: (t.features || []).join("\n"), limitations: (t.limitations || []).join("\n"),
      pricing_model: t.pricing_model || "Freemium", starting_price: t.starting_price ?? "",
      currency: t.currency || "USD", official_url: t.official_url || "",
      pricing_url: t.pricing_url || "", pricing_notes: t.pricing_notes || "",
      research_notes: t.research_notes || "", is_featured: !!t.is_featured
    });
    setTab("admin"); setSelectedTool(null); window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function deleteTool(id) {
    if (!isAdmin || !window.confirm("Delete this tool and its source records?")) return;
    const { error } = await supabase.from("tools").delete().eq("id", id);
    if (error) setMessage(error.message);
    else { setMessage("Tool deleted."); setSelectedTool(null); await Promise.all([loadTools(), loadDraftTools()]); }
  }

  async function addModel(e) {
    e.preventDefault();
    if (!isAdmin) return;
    const payload = {
      ...modelForm,
      release_date: modelForm.release_date || null,
      modalities: splitLines(modelForm.modalities),
      official_url: safeUrl(modelForm.official_url) || null,
      documentation_url: safeUrl(modelForm.documentation_url) || null,
      pricing_url: safeUrl(modelForm.pricing_url) || null,
      updated_at: new Date().toISOString()
    };
    const result = editingModelId
      ? await supabase.from("ai_models").update(payload).eq("id", editingModelId)
      : await supabase.from("ai_models").insert(payload);
    if (result.error) setMessage(result.error.message);
    else {
      setMessage("Model record saved.");
      setModelForm(EMPTY_MODEL); setEditingModelId(null); await loadModels();
    }
  }

  async function publishDraft(t) {
    if (!isAdmin) return;
    if (!t.official_url || !t.last_verified_at || t.pricing_status !== "verified") {
      return setMessage("Before publishing, add a research verification date and verify pricing from the official pricing page.");
    }
    if (!window.confirm(`Publish ${t.name}?`)) return;
    const { error } = await supabase.from("tools").update({ is_published: true, updated_at: new Date().toISOString() }).eq("id", t.id);
    if (error) setMessage(error.message);
    else { setMessage(`${t.name} published.`); await Promise.all([loadDraftTools(), loadTools()]); }
  }

  async function markVerified(t) {
    if (!isAdmin) return;
    if (!window.confirm(`Confirm that you checked ${t.name}'s official product and pricing information?`)) return;
    const now = new Date().toISOString();
    const { error } = await supabase.from("tools").update({
      pricing_verified_at: now, pricing_status: "verified", last_verified_at: now
    }).eq("id", t.id);
    if (error) setMessage(error.message);
    else { setMessage("Verification date saved. Only confirm after checking official sources."); await Promise.all([loadTools(), loadDraftTools()]); }
  }

  // RFC-4180-style CSV parser: handles commas and quoted line breaks.
  function parseCSV(text) {
    const rows = []; let row = []; let cell = ""; let quoted = false;
    const input = text.replace(/^\uFEFF/, "");
    for (let i = 0; i < input.length; i++) {
      const c = input[i], next = input[i + 1];
      if (c === '"' && quoted && next === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = !quoted;
      else if (c === "," && !quoted) { row.push(cell.trim()); cell = ""; }
      else if ((c === "\n" || c === "\r") && !quoted) {
        if (c === "\r" && next === "\n") i++;
        row.push(cell.trim()); cell = "";
        if (row.some(v => v !== "")) rows.push(row);
        row = [];
      } else cell += c;
    }
    row.push(cell.trim()); if (row.some(v => v !== "")) rows.push(row);
    return rows;
  }

  async function handleCSVUpload(e) {
    const file = e.target.files?.[0];
    setImportFile(file || null); setImportRows([]); setImportErrors([]); setImportMessage("");
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) return setImportMessage("Please upload a CSV file.");
    try {
      const parsed = parseCSV(await file.text());
      if (parsed.length < 2) return setImportMessage("The CSV has no data rows.");
      const headers = parsed[0].map(h => h.toLowerCase().trim());
      const required = ["name", "company", "category", "description", "pricing_model", "official_url"];
      const missing = required.filter(h => !headers.includes(h));
      if (missing.length) return setImportMessage("Missing columns: " + missing.join(", "));
      const rows = parsed.slice(1).map((values, i) => {
        const obj = {}; headers.forEach((h, n) => obj[h] = values[n] || "");
        obj._rowNumber = i + 2; return obj;
      });
      const errors = [];
      rows.forEach(r => {
        if (!r.name || !r.company || !r.description) errors.push(`Row ${r._rowNumber}: name, company and description are required.`);
        if (!CATEGORIES.includes(r.category)) errors.push(`Row ${r._rowNumber}: unknown category "${r.category}".`);
        if (!["Free", "Paid", "Freemium"].includes(r.pricing_model)) errors.push(`Row ${r._rowNumber}: pricing_model must be Free, Paid or Freemium.`);
        if (!safeUrl(r.official_url)) errors.push(`Row ${r._rowNumber}: invalid official_url.`);
        if (r.starting_price && (!Number.isFinite(Number(r.starting_price)) || Number(r.starting_price) < 0)) errors.push(`Row ${r._rowNumber}: invalid starting_price.`);
        if (r.last_verified_at && Number.isNaN(Date.parse(r.last_verified_at))) errors.push(`Row ${r._rowNumber}: invalid last_verified_at date.`);
      });
      setImportRows(rows); setImportErrors(errors);
      setImportMessage(`${rows.length} rows loaded; ${errors.length} validation issue(s). Imported records will remain drafts.`);
    } catch (err) { setImportMessage("Could not read CSV: " + err.message); }
  }

  async function importCSV() {
    if (!isAdmin || !importRows.length || importErrors.length) return;
    setImporting(true); setImportMessage("");
    try {
      const { data: existing, error: readError } = await supabase.from("tools").select("name,official_url");
      if (readError) throw readError;
      const norm = v => (v || "").trim().toLowerCase().replace(/\/+$/, "");
      const names = new Set((existing || []).map(x => norm(x.name)));
      const urls = new Set((existing || []).map(x => norm(x.official_url)));
      const seenNames = new Set(), seenUrls = new Set(); let duplicates = 0;
      const fresh = importRows.filter(r => {
        const n = norm(r.name), u = norm(r.official_url);
        if (names.has(n) || urls.has(u) || seenNames.has(n) || seenUrls.has(u)) { duplicates++; return false; }
        seenNames.add(n); seenUrls.add(u); return true;
      });
      if (!fresh.length) { setImportMessage(`No new records. ${duplicates} duplicate(s) skipped.`); return; }
      const payload = fresh.map(r => ({
        name: r.name.trim(), company: r.company.trim(), developer: r.developer?.trim() || null,
        category: r.category, description: r.description.trim(),
        features: splitLines(r.features), limitations: splitLines(r.limitations),
        pricing_model: r.pricing_model, starting_price: r.starting_price ? Number(r.starting_price) : null,
        currency: r.currency?.trim() || "USD", official_url: safeUrl(r.official_url),
        pricing_url: safeUrl(r.pricing_url) || null, pricing_notes: r.pricing_notes?.trim() || null,
        data_source: r.data_source?.trim() || null, research_notes: r.research_notes?.trim() || null,
        last_verified_at: r.last_verified_at || null, last_researched_at: r.last_researched_at || null,
        is_featured: ["true", "1", "yes"].includes((r.is_featured || "").toLowerCase().trim()),
        slug: r.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
        is_published: false, pricing_status: "unverified", updated_at: new Date().toISOString()
      }));
      const { error } = await supabase.from("tools").insert(payload);
      if (error) throw error;
      setImportMessage(`Imported ${payload.length} draft(s); ${duplicates} duplicate(s) skipped. Review and verify before publishing.`);
      await loadDraftTools();
    } catch (err) { setImportMessage("Import failed: " + err.message); }
    finally { setImporting(false); }
  }

  async function submitContact(e) {
    e.preventDefault();
    const { error } = await supabase.from("contact_submissions").insert(contact);
    setMessage(error ? error.message : "Thanks! Your message has been submitted.");
    if (!error) setContact({ name: "", email: "", topic: "Suggest a tool", message: "" });
  }

  function runFinder(e) {
    e.preventDefault();
    const terms = finderNeed.toLowerCase().split(/[^a-z0-9+#]+/).filter(x => x.length > 2);
    const scored = tools.map(t => {
      const text = [t.name, t.company, t.category, t.description, ...(t.features || [])].join(" ").toLowerCase();
      let score = terms.reduce((sum, term) => sum + (text.includes(term) ? 2 : 0), 0);
      if (finderCategory !== "Any category" && t.category === finderCategory) score += 3;
      if (finderBudget === "Free only" && t.pricing_model === "Free") score += 4;
      if (finderBudget === "Free or freemium" && ["Free", "Freemium"].includes(t.pricing_model)) score += 3;
      if (t.pricing_status === "verified") score += 1;
      return { ...t, _score: score };
    }).filter(t => t._score > 0).sort((a, b) => b._score - a._score).slice(0, 8);
    setFinderResults(scored);
  }

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    const matches = tools.filter(t => {
      const searchable = [
        t.name, t.company, t.developer, t.description, t.category,
        t.pricing_model, t.pricing_notes,
        ...(t.features || []), ...(t.limitations || [])
      ].filter(Boolean).join(" ").toLowerCase();

      return (category === "All categories" || t.category === category) &&
        (pricing === "Any pricing" || t.pricing_model === pricing) &&
        (!term || searchable.includes(term));
    });

    return matches.sort((a, b) => {
      if (sortBy === "name-desc") return (b.name || "").localeCompare(a.name || "");
      if (sortBy === "featured") {
        return Number(!!b.is_featured) - Number(!!a.is_featured) ||
          (a.name || "").localeCompare(b.name || "");
      }
      if (sortBy === "recent") {
        const dateA = Date.parse(a.created_at || a.updated_at || "") || 0;
        const dateB = Date.parse(b.created_at || b.updated_at || "") || 0;
        return dateB - dateA || (a.name || "").localeCompare(b.name || "");
      }
      return (a.name || "").localeCompare(b.name || "");
    });
  }, [tools, query, category, pricing, sortBy]);

  const activeDiscoverFilters = Number(!!query.trim()) +
    Number(category !== "All categories") +
    Number(pricing !== "Any pricing");
  const selected = tools.filter(t => compare.includes(t.id));
  const modelDevelopers = [...new Set(models.map(m => m.developer).filter(Boolean))].sort();
  const filteredModels = models.filter(m =>
    (modelDeveloper === "All developers" || m.developer === modelDeveloper) &&
    [m.name, m.developer, m.model_type, m.description, m.model_id, ...(m.capabilities || []), ...(m.modalities || [])]
      .join(" ").toLowerCase().includes(modelQuery.toLowerCase())
  );

  if (!supabase) return <main className="setup"><h1>AI Dukaan setup needed</h1><p>Add your Supabase project URL and anon key to the root <code>.env</code> file. Never put a service-role key in frontend code.</p></main>;

  const nav = (name, label) => <button className={tab === name ? "active" : ""} onClick={() => { setTab(name); setSelectedTool(null); }}>{label}</button>;

  return <>
    <header>
      <a className="brand" href="#" onClick={e => { e.preventDefault(); setTab("discover"); setSelectedTool(null); }}><b>AI</b> AI Dukaan</a>
      <nav>{nav("discover", "Discover")}{nav("compare", `Compare${compare.length ? ` (${compare.length})` : ""}`)}{nav("research", "Research")}{nav("models", "AI Models")}{nav("finder", "Tool Finder")}{nav("favorites", "Favourites")}{nav("contact", "Contact")}{isAdmin && nav("admin", "Admin")}</nav>
      <div>{user ? <><span className="user-email">{user.email}</span><button className="outline" onClick={signOut}>Sign out</button></> : <button className="primary" onClick={() => setAuthOpen(true)}>Sign in</button>}</div>
    </header>

    <main className="container">
      {tab !== "models" && <section className="hero">
        <span className="eyebrow">YOUR ONE-STOP AI MARKETPLACE</span>
        <h1>Find your next <em>AI superpower.</em></h1>
        <p>Explore AI tools and models, compare capabilities, understand pricing and follow links to official sources.</p>
        <div className="search"><input value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === "Enter") setTab("discover"); }} placeholder="Search tools, companies or categories…" /><span>⌕</span></div>
        <div className="stats"><div><b>{tools.length}</b><small>Published tools</small></div><div><b>{models.length}</b><small>Published models</small></div><div><b>{CATEGORIES.length}</b><small>Categories</small></div></div>
      </section>}

      {message && <div className="notice" role="status">{message}<button onClick={() => setMessage("")}>×</button></div>}

      {selectedTool ? <ToolDetail tool={selectedTool} onBack={() => setSelectedTool(null)} sources={sources[selectedTool.id] || []} loadSources={loadSources} onFavorite={() => toggleFavorite(selectedTool.id)} favorite={favorites.includes(selectedTool.id)} /> : <>
        {tab === "discover" && <>
          <section className="discover-section">
            <div className="section-title">
              <div><small>EXPLORE THE ECOSYSTEM</small><h2>Browse AI tools</h2><p className="discover-subtitle">Find the right tool by what it does, who builds it, or how it is priced.</p></div>
              <span className="result-count" aria-live="polite"><b>{filtered.length}</b> of {tools.length} tools</span>
            </div>

            <div className="discover-toolbar">
              <label className="filter-control"><span>Category</span>
                <select value={category} onChange={e => setCategory(e.target.value)} aria-label="Filter by category">
                  <option>All categories</option>{CATEGORIES.map(c => <option key={c}>{c}</option>)}
                </select>
              </label>
              <label className="filter-control"><span>Pricing</span>
                <select value={pricing} onChange={e => setPricing(e.target.value)} aria-label="Filter by pricing">
                  <option>Any pricing</option><option>Free</option><option>Freemium</option><option>Paid</option>
                </select>
              </label>
              <label className="filter-control"><span>Sort by</span>
                <select value={sortBy} onChange={e => setSortBy(e.target.value)} aria-label="Sort tools">
                  <option value="name-asc">Name: A–Z</option>
                  <option value="name-desc">Name: Z–A</option>
                  <option value="recent">Recently added</option>
                  <option value="featured">Featured first</option>
                </select>
              </label>
              {activeDiscoverFilters > 0 && <button className="clear-filters" onClick={() => { setQuery(""); setCategory("All categories"); setPricing("Any pricing"); }}>Clear filters ({activeDiscoverFilters})</button>}
            </div>

            <div className="category-shortcuts" aria-label="Quick category filters">
              <button className={category === "All categories" ? "selected" : ""} onClick={() => setCategory("All categories")}>All tools</button>
              {CATEGORIES.map(c => <button key={c} className={category === c ? "selected" : ""} onClick={() => setCategory(c)}>{c}</button>)}
            </div>

            <div className="grid">{filtered.map(t => <ToolCard key={t.id} t={t} favorite={favorites.includes(t.id)} onFavorite={() => toggleFavorite(t.id)} compare={compare.includes(t.id)} onCompare={() => toggleCompare(t.id)} onOpen={() => { setSelectedTool(t); loadSources(t.id); window.scrollTo({ top: 0, behavior: "smooth" }); }} />)}</div>
            {!filtered.length && <div className="empty discover-empty"><b>No matching tools found.</b><p>Try a different keyword or remove one of your filters.</p><button className="outline" onClick={() => { setQuery(""); setCategory("All categories"); setPricing("Any pricing"); }}>Reset discovery filters</button></div>}
          </section>
          {selected.length > 0 && <section className="comparison compare-preview"><div className="section-title"><div><small>DECISION SUPPORT</small><h2>{selected.length} tool{selected.length === 1 ? "" : "s"} selected</h2><p className="discover-subtitle">Open Compare for the full side-by-side breakdown.</p></div><button className="primary" onClick={() => setTab("compare")}>Open comparison →</button></div><div className="compare-selected-list">{selected.map(t => <span key={t.id}>{t.name}<button aria-label={`Remove ${t.name} from comparison`} onClick={() => toggleCompare(t.id)}>×</button></span>)}</div></section>}
        </>}

        {tab === "compare" && <section className="compare-page">
          <div className="section-title"><div><small>DECISION SUPPORT</small><h2>Compare AI tools</h2><p className="discover-subtitle">Evaluate features, limitations, pricing and official information side by side.</p></div><span className="result-count"><b>{selected.length}</b> / 3 selected</span></div>
          {selected.length >= 2 ? <>
            <div className="compare-selected-list">{selected.map(t => <span key={t.id}>{t.name}<button aria-label={`Remove ${t.name} from comparison`} onClick={() => toggleCompare(t.id)}>×</button></span>)}</div>
            <div className="comparison"><CompareTable tools={selected} onRemove={toggleCompare} /></div>
            <div className="compare-actions"><button className="outline" onClick={() => setCompare([])}>Clear comparison</button><button className="outline" onClick={() => setTab("discover")}>Add or change tools</button></div>
          </> : <div className="empty compare-empty"><b>{selected.length === 0 ? "Choose tools to compare" : "Choose one more tool"}</b><p>Select up to three tools from Discover using the Compare checkbox. You need at least two tools to see a side-by-side comparison.</p><button className="primary" onClick={() => setTab("discover")}>Browse AI tools →</button></div>}
        </section>}

        {tab === "research" && <ResearchDashboard tools={tools} models={models} />}

        {tab === "models" && <section className="models-page">
          <div className="models-intro">
            <div><small className="eyebrow">AI MODEL LIBRARY</small><h1>Explore AI models</h1><p>Browse models by developer, compare their capabilities and open detailed specifications only when you need them.</p></div>
            <div className="models-total"><strong>{filteredModels.length}</strong><span>models shown</span><small>of {models.length} published</small></div>
          </div>
          <div className="models-toolbar">
            <label className="model-search"><span>⌕</span><input value={modelQuery} onChange={e => setModelQuery(e.target.value)} placeholder="Search models, developers or capabilities…" aria-label="Search AI models" /></label>
            <label className="model-developer"><span>Developer</span><select value={modelDeveloper} onChange={e => setModelDeveloper(e.target.value)}><option>All developers</option>{modelDevelopers.map(d => <option key={d}>{d}</option>)}</select></label>
            {(modelQuery || modelDeveloper !== "All developers") && <button className="outline model-clear" onClick={() => { setModelQuery(""); setModelDeveloper("All developers"); }}>Clear filters</button>}
          </div>
          <div className="models-results-heading"><b>Model directory</b><span>{filteredModels.length} results</span></div>
          <div className="grid model-grid">{filteredModels.map(m => <article className="tool-card model-card" key={m.id}>
            <div className="model-card-top"><div className="tool-icon">{(m.developer || "AI").slice(0, 2).toUpperCase()}</div><div className="model-name-wrap"><h3>{m.name}</h3><small>{m.developer || "Developer not listed"}</small></div><span className="pill model-type">{m.model_type || "AI model"}</span></div>
            <p className="model-description">{m.description || "Description not yet supplied."}</p>
            <div className="model-facts"><div><small>ACCESS</small><b>{m.access_type || "Not listed"}</b></div><div><small>WEIGHTS</small><b>{m.open_weights ? "Open" : "Not stated as open"}</b></div><div><small>CONTEXT</small><b>{m.context_window || "Not listed"}</b></div></div>
            {m.capabilities?.length > 0 && <div className="chips model-capabilities">{m.capabilities.slice(0, 4).map(c => <span key={c}>{c}</span>)}{m.capabilities.length > 4 && <span>+{m.capabilities.length - 4} more</span>}</div>}
            <details className="model-specs"><summary>View full specifications <span>＋</span></summary><div className="model-spec-list">
              <p><b>API / model ID</b><span>{m.model_id || "Not listed"}</span></p><p><b>Maximum output</b><span>{m.max_output_tokens ? `${Number(m.max_output_tokens).toLocaleString()} tokens` : "Not listed"}</span></p><p><b>Modalities</b><span>{(m.modalities || []).join(", ") || "Not listed"}</span></p><p><b>Capabilities</b><span>{(m.capabilities || []).join(", ") || "Not listed"}</span></p><p><b>Release date</b><span>{m.release_date || "Not listed"}</span></p><p><b>License</b><span>{m.license || "Not stated"}</span></p><p><b>Pricing</b><span>{m.pricing_information || "Check official pricing page."}</span></p><p><b>Lifecycle</b><span>{m.lifecycle_status || "Not confirmed"}</span></p>{m.last_verified_at && <p><b>Last reviewed</b><span>{new Date(m.last_verified_at).toLocaleDateString()}</span></p>}
            </div></details>
            <div className="model-links">{m.official_url && <a href={m.official_url} target="_blank" rel="noreferrer">Official site ↗</a>}{m.documentation_url && <a href={m.documentation_url} target="_blank" rel="noreferrer">Documentation ↗</a>}{m.pricing_url && <a href={m.pricing_url} target="_blank" rel="noreferrer">Pricing ↗</a>}{m.research_source && <a href={m.research_source} target="_blank" rel="noreferrer">Source ↗</a>}</div>
          </article>)}</div>
          {!models.length && <p className="empty">No published model records yet. Admins can add researched records from the Admin tab.</p>}
          {models.length > 0 && !filteredModels.length && <p className="empty">No models match your search. Try another model name, developer or capability.</p>}
        </section>}

        {tab === "finder" && <section className="narrow"><small>RECOMMENDATION ASSISTANT</small><h2>AI Tool Finder</h2><p>Describe your task and set a budget. AI Dukaan ranks matching tools from its published directory. This is a directory-based matcher, not a generative AI service.</p><form className="form" onSubmit={runFinder}><label>What do you want to do?<textarea required value={finderNeed} onChange={e => setFinderNeed(e.target.value)} placeholder="Example: create short videos for Instagram, write code, research academic papers…" /></label><div className="two"><label>Budget<select value={finderBudget} onChange={e => setFinderBudget(e.target.value)}><option>Any budget</option><option>Free only</option><option>Free or freemium</option></select></label><label>Category<select value={finderCategory} onChange={e => setFinderCategory(e.target.value)}><option>Any category</option>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></label></div><button className="primary">Find matching tools</button></form>
          {finderResults.length > 0 && <><h3>Recommended matches</h3><div className="grid">{finderResults.map(t => <ToolCard key={t.id} t={t} favorite={favorites.includes(t.id)} onFavorite={() => toggleFavorite(t.id)} compare={compare.includes(t.id)} onCompare={() => toggleCompare(t.id)} onOpen={() => { setSelectedTool(t); loadSources(t.id); }} />)}</div></>}
          {finderNeed && finderResults.length === 0 && <p className="empty">No close matches found. Try describing the task differently or choose a broader category.</p>}
        </section>}

        {tab === "favorites" && <section><div className="section-title"><div><small>YOUR COLLECTION</small><h2>Saved favourites</h2></div></div><div className="grid">{tools.filter(t => favorites.includes(t.id)).map(t => <ToolCard key={t.id} t={t} favorite onFavorite={() => toggleFavorite(t.id)} compare={compare.includes(t.id)} onCompare={() => toggleCompare(t.id)} onOpen={() => { setSelectedTool(t); loadSources(t.id); }} />)}</div>{!favorites.length && <p className="empty">Sign in and tap the heart on a listing to save it here.</p>}</section>}

        {tab === "contact" && <section className="narrow"><small>GET IN TOUCH</small><h2>Contact AI Dukaan</h2><p>Suggest a tool, report a pricing change or discuss a partnership.</p><form className="form" onSubmit={submitContact}><label>Name<input required value={contact.name} onChange={e => setContact({ ...contact, name: e.target.value })} /></label><label>Email<input type="email" required value={contact.email} onChange={e => setContact({ ...contact, email: e.target.value })} /></label><label>Topic<select value={contact.topic} onChange={e => setContact({ ...contact, topic: e.target.value })}><option>Suggest a tool</option><option>Pricing correction</option><option>Partnership</option><option>General enquiry</option></select></label><label>Message<textarea required value={contact.message} onChange={e => setContact({ ...contact, message: e.target.value })} /></label><button className="primary">Send message</button></form></section>}

        {tab === "admin" && isAdmin && <section><small>MANAGE THE DIRECTORY</small><h2>Admin dashboard</h2><p className="muted">New imports and manual listings are drafts. Check official sources and pricing before publishing.</p>
          <div className="form admin-form"><h3>Bulk CSV import</h3><p className="muted">Upload the AI Dukaan CSV template. Records are inserted as unpublished drafts.</p><label>Select CSV file<input type="file" accept=".csv,text/csv" onChange={handleCSVUpload} /></label>{importFile && <p className="muted">{importFile.name}</p>}{importMessage && <div className="notice">{importMessage}</div>}{importErrors.map((x, i) => <p className="error-text" key={i}>{x}</p>)}{importRows.length > 0 && <><div className="table-wrap"><table><thead><tr><th>Tool</th><th>Company</th><th>Category</th><th>Pricing</th></tr></thead><tbody>{importRows.slice(0, 30).map((r, i) => <tr key={i}><td>{r.name}</td><td>{r.company}</td><td>{r.category}</td><td>{r.pricing_model}</td></tr>)}</tbody></table></div><button className="primary" disabled={importing || importErrors.length > 0} onClick={importCSV}>{importing ? "Importing…" : "Import as drafts"}</button></>}</div>

          <form className="form admin-form" onSubmit={saveTool}><h3>{editingId ? "Edit listing" : "Add a tool (saved as draft)"}</h3>
            <div className="two"><label>Tool name<input required value={toolForm.name} onChange={e => setToolForm({ ...toolForm, name: e.target.value })} /></label><label>Company / publisher<input required value={toolForm.company} onChange={e => setToolForm({ ...toolForm, company: e.target.value })} /></label></div>
            <div className="two"><label>Developer<input value={toolForm.developer} onChange={e => setToolForm({ ...toolForm, developer: e.target.value })} /></label><label>Category<select value={toolForm.category} onChange={e => setToolForm({ ...toolForm, category: e.target.value })}>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></label></div>
            <div className="two"><label>Pricing model<select value={toolForm.pricing_model} onChange={e => setToolForm({ ...toolForm, pricing_model: e.target.value })}><option>Free</option><option>Freemium</option><option>Paid</option></select></label><label>Starting price<input type="number" min="0" step="0.01" value={toolForm.starting_price} onChange={e => setToolForm({ ...toolForm, starting_price: e.target.value })} /></label></div>
            <label>Description<textarea required value={toolForm.description} onChange={e => setToolForm({ ...toolForm, description: e.target.value })} /></label>
            <div className="two"><label>Features (one per line)<textarea value={toolForm.features} onChange={e => setToolForm({ ...toolForm, features: e.target.value })} /></label><label>Limitations (one per line)<textarea value={toolForm.limitations} onChange={e => setToolForm({ ...toolForm, limitations: e.target.value })} /></label></div>
            <div className="two"><label>Official product URL<input type="url" required value={toolForm.official_url} onChange={e => setToolForm({ ...toolForm, official_url: e.target.value })} /></label><label>Official pricing URL<input type="url" value={toolForm.pricing_url} onChange={e => setToolForm({ ...toolForm, pricing_url: e.target.value })} /></label></div>
            <label>Pricing notes<input value={toolForm.pricing_notes} onChange={e => setToolForm({ ...toolForm, pricing_notes: e.target.value })} /></label>
            <div className="two"><label>Research source name<input value={toolForm.source_name} onChange={e => setToolForm({ ...toolForm, source_name: e.target.value })} placeholder="Official pricing / documentation" /></label><label>Research source URL<input type="url" value={toolForm.source_url} onChange={e => setToolForm({ ...toolForm, source_url: e.target.value })} /></label></div>
            <label>Research notes<textarea value={toolForm.research_notes} onChange={e => setToolForm({ ...toolForm, research_notes: e.target.value })} /></label>
            <label className="check-label"><input type="checkbox" checked={toolForm.is_featured} onChange={e => setToolForm({ ...toolForm, is_featured: e.target.checked })} /> Feature this listing</label>
            <div className="actions"><button className="primary">Save draft</button>{editingId && <button type="button" className="outline" onClick={() => { setEditingId(null); setToolForm(EMPTY_TOOL); }}>Cancel edit</button>}</div>
          </form>

          <h3>Draft review ({draftTools.length})</h3>
          <div className="admin-list">{draftTools.map(t => <div key={t.id}><span><b>{t.name}</b><small>{t.company} · {t.category} · {t.pricing_model}</small><small>Pricing: {t.pricing_status || "unverified"} · Research verified: {t.last_verified_at ? new Date(t.last_verified_at).toLocaleDateString() : "No"}</small></span><span className="admin-actions"><button className="outline" onClick={() => editTool(t)}>Edit</button><button className="outline" onClick={() => markVerified(t)}>Mark verified</button><button className="primary" onClick={() => publishDraft(t)}>Publish</button><button className="danger" onClick={() => deleteTool(t.id)}>Delete</button></span></div>)}</div>

          <form className="form admin-form" onSubmit={addModel}><h3>{editingModelId ? "Edit AI model" : "Add AI model"}</h3>
            <div className="two"><label>Model name<input required value={modelForm.name} onChange={e => setModelForm({ ...modelForm, name: e.target.value })} /></label><label>Developer<input required value={modelForm.developer} onChange={e => setModelForm({ ...modelForm, developer: e.target.value })} /></label></div>
            <div className="two"><label>Model type<input value={modelForm.model_type} onChange={e => setModelForm({ ...modelForm, model_type: e.target.value })} /></label><label>Access type<input value={modelForm.access_type} onChange={e => setModelForm({ ...modelForm, access_type: e.target.value })} /></label></div>
            <label>Description<textarea value={modelForm.description} onChange={e => setModelForm({ ...modelForm, description: e.target.value })} /></label>
            <div className="two"><label>Context window<input value={modelForm.context_window} onChange={e => setModelForm({ ...modelForm, context_window: e.target.value })} /></label><label>Modalities<input value={modelForm.modalities} onChange={e => setModelForm({ ...modelForm, modalities: e.target.value })} /></label></div>
            <div className="two"><label>Release date<input type="date" value={modelForm.release_date} onChange={e => setModelForm({ ...modelForm, release_date: e.target.value })} /></label><label>License<input value={modelForm.license} onChange={e => setModelForm({ ...modelForm, license: e.target.value })} /></label></div>
            <label>Pricing information<input value={modelForm.pricing_information} onChange={e => setModelForm({ ...modelForm, pricing_information: e.target.value })} /></label>
            <div className="two"><label>Official URL<input type="url" value={modelForm.official_url} onChange={e => setModelForm({ ...modelForm, official_url: e.target.value })} /></label><label>Documentation URL<input type="url" value={modelForm.documentation_url} onChange={e => setModelForm({ ...modelForm, documentation_url: e.target.value })} /></label></div>
            <label>Pricing URL<input type="url" value={modelForm.pricing_url} onChange={e => setModelForm({ ...modelForm, pricing_url: e.target.value })} /></label>
            <div className="two"><label>Publication status<select value={modelForm.status} onChange={e => setModelForm({ ...modelForm, status: e.target.value })}><option value="draft">Draft</option><option value="published">Published</option></select></label><label className="check-label"><input type="checkbox" checked={modelForm.open_weights} onChange={e => setModelForm({ ...modelForm, open_weights: e.target.checked })} /> Open weights</label></div>
            <button className="primary">Save model record</button>
          </form>
          <h3>Published tools</h3><div className="admin-list">{tools.map(t => <div key={t.id}><span><b>{t.name}</b><small>{t.category} · {t.pricing_model} · {t.pricing_status || "unverified"}</small></span><span className="admin-actions"><button className="outline" onClick={() => editTool(t)}>Edit</button><button className="outline" onClick={() => markVerified(t)}>Mark verified</button><button className="danger" onClick={() => deleteTool(t.id)}>Delete</button></span></div>)}</div>
        </section>}
      </>}
    </main>

    <footer>© {new Date().getFullYear()} AI Dukaan · Verify current plans on the vendor's official website before buying.</footer>

    {authOpen && <div className="overlay"><form className="auth form" onSubmit={recoveryMode ? updatePassword : forgotMode ? sendPasswordReset : signIn}>
      <button type="button" className="x" onClick={() => { setAuthOpen(false); setForgotMode(false); setRecoveryMode(false); }}>×</button>
      <h2>{recoveryMode ? "Create new password" : forgotMode ? "Forgot password?" : authMode === "signin" ? "Welcome back" : "Create an account"}</h2>
      {!recoveryMode && <label>Email<input type="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>}
      {recoveryMode ? <><label>New password<input type="password" minLength="6" required value={newPassword} onChange={e => setNewPassword(e.target.value)} /></label><button className="primary">Update password</button></> :
        forgotMode ? <><button className="primary">Send recovery email</button><button type="button" className="link" onClick={() => setForgotMode(false)}>Back to sign in</button></> :
        <><label>Password<input type="password" minLength="6" required value={password} onChange={e => setPassword(e.target.value)} /></label><button className="primary">{authMode === "signin" ? "Sign in" : "Create account"}</button>{authMode === "signin" && <button type="button" className="link" onClick={() => setForgotMode(true)}>Forgot password?</button>}<button type="button" className="link" onClick={() => setAuthMode(authMode === "signin" ? "signup" : "signin")}>{authMode === "signin" ? "Need an account? Sign up" : "Already registered? Sign in"}</button></>}
    </form></div>}
  </>;
}

function ToolCard({ t, favorite, onFavorite, compare, onCompare, onOpen }) {
  return <article className="tool-card">
    <div className="card-head"><div className="tool-icon">{(t.name || "AI").slice(0, 2).toUpperCase()}</div><div><h3>{t.name}</h3><small>{t.company}</small></div><button className="heart" title="Save favourite" onClick={onFavorite}>{favorite ? "♥" : "♡"}</button></div>
    <span className="pill">{t.category}</span><p>{t.description}</p>
    <div className="chips"><span>{t.pricing_model}</span>{t.starting_price != null && <span>From {t.starting_price} {t.currency || "USD"}</span>}{t.is_featured && <span>Featured</span>}</div>
    {t.pricing_status === "verified" && <small className="card-verification">Pricing marked verified · check vendor page for current terms</small>}
    <div className="card-foot"><button className="link" onClick={onOpen}>View details →</button><label><input type="checkbox" checked={compare} onChange={onCompare} /> Compare</label></div>
  </article>;
}

function ToolDetail({ tool, onBack, sources, loadSources, onFavorite, favorite }) {
  useEffect(() => { if (!sources.length) loadSources(tool.id); }, [tool.id]);
  return <section className="detail-page">
    <button className="outline" onClick={onBack}>← Back to directory</button>
    <div className="detail-heading"><div><span className="pill">{tool.category}</span><h1>{tool.name}</h1><p className="muted">{tool.company}{tool.developer ? ` · Developed by ${tool.developer}` : ""}</p></div><button className="outline" onClick={onFavorite}>{favorite ? "♥ Saved" : "♡ Save favourite"}</button></div>
    <p className="detail-description">{tool.description}</p>
    <div className="detail-grid">
      <div className="tool-card"><h3>Key features</h3><ul>{(tool.features || []).length ? tool.features.map((x, i) => <li key={i}>{x}</li>) : <li>Not yet documented.</li>}</ul></div>
      <div className="tool-card"><h3>Limitations</h3><ul>{(tool.limitations || []).length ? tool.limitations.map((x, i) => <li key={i}>{x}</li>) : <li>Not yet documented.</li>}</ul></div>
      <div className="tool-card"><h3>Pricing</h3><p><b>{tool.pricing_model}</b>{tool.starting_price != null ? ` · From ${tool.starting_price} ${tool.currency || "USD"}` : ""}</p><p>{tool.pricing_notes || "Check the vendor's current pricing page."}</p><p className="muted">Pricing status: {tool.pricing_status || "unverified"}{tool.pricing_verified_at ? ` · Checked ${new Date(tool.pricing_verified_at).toLocaleDateString()}` : ""}</p></div>
      <div className="tool-card"><h3>Official links</h3><p><a href={tool.official_url} target="_blank" rel="noreferrer">Official website ↗</a></p>{tool.pricing_url && <p><a href={tool.pricing_url} target="_blank" rel="noreferrer">Pricing page ↗</a></p>}</div>
    </div>
    <div className="tool-card sources-card"><h3>Research sources</h3>{sources.length ? sources.map(s => <p key={s.id}><a href={s.source_url} target="_blank" rel="noreferrer">{s.source_name} ↗</a>{s.notes && <small className="muted"> — {s.notes}</small>}</p>) : <p className="muted">No source records have been added yet. Treat unreferenced details as unverified.</p>}</div>
  </section>;
}


function ResearchDashboard({ tools, models }) {
  const count = (items, predicate) => items.filter(predicate).length;
  const categoryCounts = CATEGORIES.map(name => ({ name, count: count(tools, t => t.category === name) })).filter(x => x.count).sort((a,b) => b.count-a.count || a.name.localeCompare(b.name));
  const pricingTypes = ["Free", "Freemium", "Paid", "Other / not stated"].map(name => ({
    name,
    count: count(tools, t => name === "Other / not stated" ? !["Free", "Freemium", "Paid"].includes(String(t.pricing_model || "").trim()) : String(t.pricing_model || "").toLowerCase() === name.toLowerCase())
  })).filter(x => x.count);
  const sourceLinked = count(tools, t => !!(t.source_url || t.source_name));
  const officialLinked = count(tools, t => !!t.official_url);
  const pricingLinked = count(tools, t => !!t.pricing_url);
  const pricingVerified = count(tools, t => t.pricing_status === "verified" && !!t.pricing_verified_at);
  const modelOfficialLinked = count(models, m => !!(m.official_url || m.documentation_url || m.research_source));
  const totalCategorySlots = CATEGORIES.length;
  const pct = (n, total) => total ? Math.round(n / total * 100) : 0;
  const top = Math.max(1, ...categoryCounts.map(x => x.count));
  return <section className="research-page">
    <div className="section-title"><div><small>ECOSYSTEM INTELLIGENCE</small><h2>AI ecosystem research</h2><p className="discover-subtitle">A live snapshot of the records currently published in AI Dukaan—not an estimate of every AI product or model worldwide.</p></div><span className="result-count">Live directory data</span></div>
    <div className="research-metrics">
      <article className="research-metric"><small>Published AI tools</small><strong>{tools.length}</strong><span>Tool records in the directory</span></article>
      <article className="research-metric"><small>Published AI models</small><strong>{models.length}</strong><span>Model records in the directory</span></article>
      <article className="research-metric"><small>Categories represented</small><strong>{categoryCounts.length}<i> / {totalCategorySlots}</i></strong><span>Of the directory's categories</span></article>
      <article className="research-metric"><small>Tool pricing verified</small><strong>{pricingVerified}<i> / {tools.length}</i></strong><span>Marked verified with a verification date</span></article>
    </div>
    <div className="research-grid">
      <article className="tool-card research-panel"><div className="research-panel-head"><div><small>DIRECTORY COMPOSITION</small><h3>Tools by category</h3></div><span>{tools.length} total</span></div>
        {categoryCounts.length ? <div className="research-bars">{categoryCounts.map(x => <div className="research-bar-row" key={x.name}><div><span>{x.name}</span><b>{x.count}</b></div><div className="research-track"><span style={{width:`${pct(x.count,top)}%`}} /></div></div>)}</div> : <p className="muted">No published tool records to analyse yet.</p>}
      </article>
      <article className="tool-card research-panel"><div className="research-panel-head"><div><small>PRICING SNAPSHOT</small><h3>Pricing models</h3></div><span>Tool records</span></div>
        {pricingTypes.length ? <div className="research-bars">{pricingTypes.map(x => <div className="research-bar-row" key={x.name}><div><span>{x.name}</span><b>{x.count}</b></div><div className="research-track"><span style={{width:`${pct(x.count,Math.max(1,...pricingTypes.map(y=>y.count)))}%`}} /></div></div>)}</div> : <p className="muted">Pricing classifications have not been added yet.</p>}
        <p className="research-note">Pricing labels are stored directory classifications. They do not guarantee that a free tier or price is unchanged today.</p>
      </article>
    </div>
    <article className="tool-card research-panel"><div className="research-panel-head"><div><small>RESEARCH COVERAGE</small><h3>Source and verification coverage</h3></div><span>Based on populated fields</span></div>
      <div className="coverage-list">
        <div><span>Tools with a source reference</span><b>{sourceLinked} / {tools.length} ({pct(sourceLinked,tools.length)}%)</b></div>
        <div><span>Tools with an official website link</span><b>{officialLinked} / {tools.length} ({pct(officialLinked,tools.length)}%)</b></div>
        <div><span>Tools with a pricing-page link</span><b>{pricingLinked} / {tools.length} ({pct(pricingLinked,tools.length)}%)</b></div>
        <div><span>Models with an official / documentation / research link</span><b>{modelOfficialLinked} / {models.length} ({pct(modelOfficialLinked,models.length)}%)</b></div>
      </div>
      <p className="research-note">A link being present is not proof that every claim on a record has been independently checked. Verification counts only records explicitly marked verified with a date.</p>
    </article>
    <div className="research-grid">
      <article className="tool-card research-panel"><small>HOW TO READ THESE NUMBERS</small><h3>Methodology</h3><ul className="research-method"><li>Counts are calculated from published tool and model records loaded from the AI Dukaan database.</li><li>Category totals use each tool's stored category; a tool is counted once.</li><li>Pricing distribution uses the stored pricing model label, not a live checkout or regional price check.</li><li>Source coverage measures whether a source or official URL field is populated; it does not score source quality.</li><li>Verification is counted only when pricing status is marked “verified” and a verification timestamp exists.</li></ul></article>
      <article className="tool-card research-panel"><small>RESEARCH LIMITATIONS</small><h3>What this snapshot does not claim</h3><ul className="research-method"><li>It is not a census of all AI tools, companies, or foundation models in the global market.</li><li>It does not estimate market share, adoption, revenue, accuracy, or model performance.</li><li>Pricing, features, availability, and model specifications can change; always confirm on the linked provider page.</li><li>Records without adequate sources or a recent review date should be treated as unverified.</li></ul></article>
    </div>
    <article className="tool-card research-panel"><div className="research-panel-head"><div><small>PRIMARY REFERENCE POINTS</small><h3>Official research links</h3></div><span>Provider documentation</span></div>
      <div className="research-links"><a href="https://platform.openai.com/docs/models" target="_blank" rel="noreferrer">OpenAI model documentation ↗</a><a href="https://platform.claude.com/docs/en/about-claude/models/overview" target="_blank" rel="noreferrer">Anthropic model overview ↗</a><a href="https://ai.google.dev/gemini-api/docs/models" target="_blank" rel="noreferrer">Google Gemini model documentation ↗</a><a href="https://docs.mistral.ai/getting-started/models/" target="_blank" rel="noreferrer">Mistral model documentation ↗</a><a href="https://api-docs.deepseek.com/" target="_blank" rel="noreferrer">DeepSeek API documentation ↗</a><a href="https://docs.cohere.com/" target="_blank" rel="noreferrer">Cohere documentation ↗</a></div>
      <p className="research-note">These are starting points for primary-source research. Individual records should link to the exact official page supporting their details.</p>
    </article>
  </section>;
}

function CompareTable({ tools, onRemove }) {
  const rows = [
    ["Developer / company", t => t.company || t.developer || "Not listed"],
    ["Category", t => t.category || "Not listed"],
    ["Best-fit use cases", t => `${t.category || "General use"}. ${t.description || "Use-case details not listed."}`],
    ["Key features", t => <ul className="compare-list">{(t.features || []).length ? t.features.map((x, i) => <li key={i}>{x}</li>) : <li>Not documented</li>}</ul>],
    ["Limitations", t => <ul className="compare-list">{(t.limitations || []).length ? t.limitations.map((x, i) => <li key={i}>{x}</li>) : <li>Not documented</li>}</ul>],
    ["Pricing model", t => t.pricing_model || "Not listed"],
    ["Starting price", t => t.starting_price == null ? "Not listed" : `${t.starting_price} ${t.currency || "USD"}`],
    ["Pricing details", t => t.pricing_notes || "Check the official pricing page for current plans."],
    ["Pricing verification", t => t.pricing_status === "verified" && t.pricing_verified_at ? `Marked verified ${new Date(t.pricing_verified_at).toLocaleDateString()}` : "Needs independent review"],
    ["Official website", t => t.official_url ? <a href={t.official_url} target="_blank" rel="noreferrer">Visit official website ↗</a> : "Not provided"],
    ["Pricing page", t => t.pricing_url ? <a href={t.pricing_url} target="_blank" rel="noreferrer">View pricing ↗</a> : "Not provided"]
  ];
  return <div className="table-wrap compare-table-wrap"><table className="compare-table"><thead><tr><th scope="col">Comparison</th>{tools.map(t => <th scope="col" key={t.id}><div className="compare-column-heading"><span>{t.name}</span>{onRemove && <button className="remove-compare" onClick={() => onRemove(t.id)} aria-label={`Remove ${t.name}`}>Remove ×</button>}</div><small>{t.company}</small></th>)}</tr></thead><tbody>{rows.map(([label, render]) => <tr key={label}><th scope="row">{label}</th>{tools.map(t => <td key={t.id}>{render(t)}</td>)}</tr>)}</tbody></table></div>;
}

createRoot(document.getElementById("root")).render(<App />);
