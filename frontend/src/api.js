const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5000";

export async function doFetch(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const opts = {
    credentials: "include", // important for Flask session
    headers: { "Content-Type": "application/json" },
    ...options,
  };

  if (options.body && typeof options.body !== "string") {
    opts.body = JSON.stringify(options.body);
  }

  const res = await fetch(url, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "API error");
  return data;
}
