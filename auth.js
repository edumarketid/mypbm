const SESSION_KEY = "mypbm_guru_session_v1";
const LOCAL_PASS_OVERRIDE_KEY = "mypbm_guru_pass_override_v1";

function getSupabase() {
  if (window.supabase && typeof SUPABASE_URL !== "undefined") {
    return window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  return null;
}

function normalisasiNomorHP(hp) {
  let clean = (hp || "").toString().replace(/[^0-9]/g, "");
  if (clean.startsWith("62")) clean = "0" + clean.slice(2);
  if (clean.startsWith("8")) clean = "0" + clean;
  return clean;
}

function getGuruSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function setGuruSession(data) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(data));
}

function clearGuruSession() {
  localStorage.removeItem(SESSION_KEY);
}

async function loginDenganNomorHP(noHpInput, passwordInput) {
  const hpNorm = normalisasiNomorHP(noHpInput);
  if (!hpNorm || hpNorm.length < 9) {
    throw new Error("Masukkan nomor HP yang valid.");
  }

  const db = getSupabase();
  if (!db) throw new Error("Koneksi Supabase belum terkonfigurasi.");

  const { data: gurus, error } = await db.from("guru").select("*");
  if (error) throw new Error("Gagal membaca data guru: " + error.message);

  const matched = (gurus || []).find(g => {
    const dbHp = normalisasiNomorHP(g.no_hp || g.hp || g.telepon || g.wa || "");
    return dbHp && dbHp === hpNorm;
  });

  if (!matched) {
    throw new Error("Nomor HP tidak terdaftar di database guru SMKN 1 Wakatobi.");
  }

  const localOverrides = JSON.parse(localStorage.getItem(LOCAL_PASS_OVERRIDE_KEY) || "{}");
  const validPassword = localOverrides[hpNorm] || matched.password || APP_INFO.default_password;

  if (passwordInput !== validPassword) {
    throw new Error("Kata sandi salah. Gunakan 123456 jika belum pernah diubah.");
  }

  const sessionData = {
    id: matched.id || null,
    nama_guru: matched.nama_guru || matched.nama || "Guru",
    nip: matched.nip || "",
    no_hp: hpNorm
  };

  setGuruSession(sessionData);
  return sessionData;
}

async function ubahPasswordGuru(passwordBaru) {
  const session = getGuruSession();
  if (!session) throw new Error("Sesi berakhir, silakan login ulang.");

  const db = getSupabase();
  if (db && session.id) {
    // Coba simpan ke kolom password tabel guru jika kolom tersedia
    await db.from("guru").update({ password: passwordBaru }).eq("id", session.id);
  }

  const localOverrides = JSON.parse(localStorage.getItem(LOCAL_PASS_OVERRIDE_KEY) || "{}");
  localOverrides[session.no_hp] = passwordBaru;
  localStorage.setItem(LOCAL_PASS_OVERRIDE_KEY, JSON.stringify(localOverrides));
}
