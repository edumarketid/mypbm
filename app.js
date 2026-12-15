const CACHE_DATA_GURU_KEY = "mypbm_cache_payload_v4";
let activeHariFilter = "SEMUA";
let currentGuruData = null;

function normalisasiNama(nama) {
  return (nama || "")
    .split(",")[0]
    .replace(/^(drs\.?|dr\.?|ir\.?|h\.?|hj\.?|ust\.?)\s+/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function getNamaMapelDariKode(kode) {
  if (!kode) return "Mata Pelajaran";
  const found = MASTER_KODE_MAPEL.find(m => m.kode === kode.toUpperCase());
  return found ? found.nama : `Mata Pelajaran (${kode})`;
}

function getHariIniIndonesia() {
  const mapHari = ["MINGGU", "SENIN", "SELASA", "RABU", "KAMIS", "JUMAT", "SABTU"];
  return mapHari[new Date().getDay()];
}

document.addEventListener("DOMContentLoaded", () => {
  bindUIEvents();
  const session = getGuruSession();
  if (session) {
    masukKeDashboard(session);
  }
});

function bindUIEvents() {
  document.getElementById("formLoginGuru")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errBox = document.getElementById("loginErrorBox");
    const btn = document.getElementById("btnSubmitLogin");
    errBox.classList.add("hidden");
    btn.disabled = true;
    btn.textContent = "Memeriksa akun...";

    try {
      const hp = document.getElementById("inpNoHp").value;
      const pass = document.getElementById("inpPassword").value;
      const session = await loginDenganNomorHP(hp, pass);
      masukKeDashboard(session);
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.remove("hidden");
    } finally {
      btn.disabled = false;
      btn.textContent = "Masuk ke Portal Guru";
    }
  });

  document.getElementById("btnLogout")?.addEventListener("click", () => {
    if (!confirm("Keluar dari akun guru?")) return;
    clearGuruSession();
    location.reload();
  });

  document.getElementById("btnRefreshData")?.addEventListener("click", async () => {
    const session = getGuruSession();
    if (session) await muatDataJadwalDanTugasGuru(session, true);
  });

  document.getElementById("btnPrintJadwal")?.addEventListener("click", () => window.print());

  document.querySelectorAll(".nav-item").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".nav-item").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".tab-view").forEach(v => v.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(btn.dataset.target)?.classList.add("active");
    });
  });

  document.querySelectorAll("#filterHariPills .pill-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#filterHariPills .pill-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      activeHariFilter = btn.dataset.hari;
      if (currentGuruData) renderJadwalPribadi(currentGuruData);
    });
  });

  document.getElementById("formGantiPassword")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const p1 = document.getElementById("newPass1").value;
    const p2 = document.getElementById("newPass2").value;
    if (p1 !== p2) return alert("Konfirmasi kata sandi tidak cocok.");
    try {
      await ubahPasswordGuru(p1);
      alert("Kata sandi berhasil diperbarui!");
      document.getElementById("formGantiPassword").reset();
    } catch (err) {
      alert(err.message);
    }
  });
}

async function masukKeDashboard(session) {
  document.getElementById("loginScreen").classList.add("hidden");
  document.getElementById("appDashboard").classList.remove("hidden");

  document.getElementById("txtNamaGuruHeader").textContent = session.nama_guru;
  document.getElementById("txtNipGuruHeader").textContent = session.nip ? `NIP. ${session.nip}` : `HP: ${session.no_hp}`;
  document.getElementById("profNama").textContent = session.nama_guru;
  document.getElementById("profNip").textContent = session.nip || "-";
  document.getElementById("profHp").textContent = session.no_hp;

  await muatDataJadwalDanTugasGuru(session, true);
}

// Ekstrak semua item slot dalam satu sel rombel apapun bentuk datanya (array, object, atau string seperti "S27")
function ekstrakItemSelRombel(rawCell) {
  if (!rawCell) return [];
  const items = Array.isArray(rawCell) ? rawCell : [rawCell];
  const hasil = [];

  items.forEach(entry => {
    if (!entry) return;
    if (typeof entry === "object") {
      const kg = Number(entry.kode_guru ?? entry.guru ?? entry.kode ?? entry.id_guru);
      const km = (entry.kode_mapel ?? entry.mapel ?? "").toString().trim();
      if (!isNaN(kg) && kg > 0) {
        hasil.push({ kode_guru: kg, kode_mapel: km });
      }
    } else if (typeof entry === "string") {
      const str = entry.trim();
      // Format seperti "S27", "S-27", "27-S", atau "27"
      const matchHurufAngka = str.match(/^([A-Za-z]+)[-_\s]*(\d+)$/);
      const matchAngkaHuruf = str.match(/^(\d+)[-_\s]*([A-Za-z]+)$/);
      const matchAngkaSaja = str.match(/^(\d+)$/);
      if (matchHurufAngka) {
        hasil.push({ kode_mapel: matchHurufAngka[1].toUpperCase(), kode_guru: Number(matchHurufAngka[2]) });
      } else if (matchAngkaHuruf) {
        hasil.push({ kode_guru: Number(matchAngkaHuruf[1]), kode_mapel: matchAngkaHuruf[2].toUpperCase() });
      } else if (matchAngkaSaja) {
        hasil.push({ kode_guru: Number(matchAngkaSaja[1]), kode_mapel: "" });
      }
    }
  });
  return hasil;
}

async function muatDataJadwalDanTugasGuru(session, forceRefresh = false) {
  const statusEl = document.getElementById("connStatusText");
  const cacheKey = `${CACHE_DATA_GURU_KEY}_${session.no_hp}`;

  if (!forceRefresh) {
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      currentGuruData = JSON.parse(cached);
      renderSemuaTampilanGuru(currentGuruData);
    }
  }

  const db = getSupabase();
  if (!db) {
    statusEl.textContent = "🟡 Mode Offline (Cache Lokal)";
    return;
  }

  statusEl.textContent = "⏳ Menyinkronkan dari Supabase...";
  try {
    // 1. Ambil seluruh baris jadwal harian terlebih dahulu (tanpa bergantung urutan updated_at dokumen)
    const { data: allJadwalRows, error: errAllJ } = await db
      .from("sk_jadwal_harian")
      .select("*")
      .order("jam_ke");

    if (errAllJ) throw errAllJ;

    const { data: dokList, error: errDok } = await db
      .from("sk_dokumen")
      .select("*")
      .order("updated_at", { ascending: false });

    if (errDok) throw errDok;
    if (!dokList || dokList.length === 0) {
      statusEl.textContent = "⚠️ Tabel sk_dokumen kosong";
      return;
    }

    // Pilih sk_id yang memiliki baris di sk_jadwal_harian
    let dokAktif = dokList[0];
    let jadwalRowsDb = [];

    if (allJadwalRows && allJadwalRows.length > 0) {
      for (const d of dokList) {
        const rowsForDok = allJadwalRows.filter(r => r.sk_id === d.id);
        if (rowsForDok.length > 0) {
          dokAktif = d;
          jadwalRowsDb = rowsForDok;
          break;
        }
      }
      if (jadwalRowsDb.length === 0) {
        jadwalRowsDb = allJadwalRows;
      }
    }

    const skId = dokAktif.id;

    // 2. Ambil pembagian tugas & guru wali
    const [resTugas, resWali] = await Promise.all([
      db.from("sk_pembagian_tugas").select("*").eq("sk_id", skId).order("urutan"),
      db.from("sk_guru_wali").select("*").eq("sk_id", skId)
    ]);

    if (resTugas.error) throw resTugas.error;

    const allTugas = resTugas.data || [];
    const namaKey = normalisasiNama(session.nama_guru);
    const nipClean = (session.nip || "").replace(/\s+/g, "");

    const matchGuru = (row) => {
      const rowNip = (row.nip || "").replace(/\s+/g, "");
      if (nipClean && rowNip && nipClean === rowNip) return true;
      const rowNama = normalisasiNama(row.nama_guru);
      return rowNama === namaKey ||
        (namaKey.length >= 6 && rowNama.includes(namaKey)) ||
        (rowNama.length >= 6 && namaKey.includes(rowNama));
    };

    const listSK = allTugas.filter(t => (t.mode_data || "SK") === "SK");
    const listLap = allTugas.filter(t => t.mode_data === "LAPANGAN");

    const tugasSK = listSK.find(matchGuru) || null;
    const tugasLapangan = listLap.find(matchGuru) || tugasSK;

    const kandidatKodeGuru = new Set();
    if (tugasLapangan) {
      if (tugasLapangan.kode_guru) kandidatKodeGuru.add(Number(tugasLapangan.kode_guru));
      if (tugasLapangan.urutan) kandidatKodeGuru.add(Number(tugasLapangan.urutan));
      const idxDiLap = listLap.findIndex(t => t.id === tugasLapangan.id);
      if (idxDiLap !== -1) kandidatKodeGuru.add(idxDiLap + 1);
    }
    if (tugasSK) {
      if (tugasSK.kode_guru) kandidatKodeGuru.add(Number(tugasSK.kode_guru));
      if (tugasSK.urutan) kandidatKodeGuru.add(Number(tugasSK.urutan));
      const idxDiSK = listSK.findIndex(t => t.id === tugasSK.id);
      if (idxDiSK !== -1) kandidatKodeGuru.add(idxDiSK + 1);
    }

    const kodeUtama = tugasLapangan
      ? Number(tugasLapangan.kode_guru || tugasLapangan.urutan || 0)
      : (tugasSK ? Number(tugasSK.kode_guru || tugasSK.urutan || 0) : null);

    // 3. Ekstrak jadwal pribadi dari seluruh key rombel di dalam slots
    const jadwalPribadi = [];
    const contohSlotsMentah = jadwalRowsDb.length > 0 ? JSON.stringify(jadwalRowsDb[0].slots).slice(0, 220) : "kosong";

    jadwalRowsDb.forEach(row => {
      let slots = row.slots || {};
      if (typeof slots === "string") {
        try { slots = JSON.parse(slots); } catch (e) { slots = {}; }
      }

      // Iterasi semua key yang ada di slots (baik lowercase maupun uppercase)
      Object.keys(slots).forEach(rawKey => {
        const rombelInfo = ROMBEL_KEYS.find(r => r.key.toLowerCase() === rawKey.toLowerCase());
        const labelRombel = rombelInfo ? rombelInfo.label : rawKey.toUpperCase().replace("_", " ");
        const parsedItems = ekstrakItemSelRombel(slots[rawKey]);

        parsedItems.forEach(item => {
          if (kandidatKodeGuru.has(item.kode_guru)) {
            jadwalPribadi.push({
              hari: (row.hari || "").toUpperCase().trim(),
              jam_ke: Number(row.jam_ke),
              waktu: row.waktu || "-",
              rombel: labelRombel,
              kode_mapel: item.kode_mapel || "-",
              nama_mapel: getNamaMapelDariKode(item.kode_mapel)
            });
          }
        });
      });
    });

    const dataWali = (resWali.data || []).find(w => normalisasiNama(w.nama_guru) === namaKey) || null;

    const infoDebug = [
      `Total baris sk_jadwal_harian: ${jadwalRowsDb.length}`,
      `Kode Guru dicari: [${Array.from(kandidatKodeGuru).join(", ")}]`,
      `Contoh isi slots baris-1: ${contohSlotsMentah}`
    ].join(" | ");

    currentGuruData = {
      dokumen: dokAktif,
      tugasSK,
      tugasLapangan,
      kodeGuruLapangan: kodeUtama,
      jadwalPribadi,
      dataWali,
      infoDebug
    };

    localStorage.setItem(cacheKey, JSON.stringify(currentGuruData));
    renderSemuaTampilanGuru(currentGuruData);
    statusEl.textContent = jadwalPribadi.length > 0
      ? "🟢 Tersinkron dengan Jadwal Kurikulum"
      : "⚠️ Format Slots Belum Cocok";
  } catch (err) {
    console.error("Error muatDataJadwalDanTugasGuru:", err);
    statusEl.textContent = "🔴 Error: " + err.message;
  }
}

function renderSemuaTampilanGuru(data) {
  const { dokumen, tugasSK, tugasLapangan, kodeGuruLapangan, jadwalPribadi, dataWali } = data;

  document.getElementById("badgePeriodeAktif").textContent =
    `Semester ${dokumen.semester} TA ${dokumen.tahun_ajaran}`;
  document.getElementById("profNomorSK").textContent = dokumen.nomor_sk || "-";
  document.getElementById("kodeGuruBadge").textContent =
    kodeGuruLapangan ? `Kode Guru: #${kodeGuruLapangan}` : "Kode Guru: -";

  const hariIni = getHariIniIndonesia();
  const jpHariIni = jadwalPribadi.filter(j => j.hari === hariIni).length;
  const totalLapangan = tugasLapangan
    ? ROMBEL_KEYS.reduce((s, r) => s + Number(tugasLapangan.jp_rombel?.[r.key] || 0), 0)
    : jadwalPribadi.length;
  const totalSK = tugasSK
    ? ROMBEL_KEYS.reduce((s, r) => s + Number(tugasSK.jp_rombel?.[r.key] || 0), 0)
    : 0;

  document.getElementById("statJamHariIni").textContent = `${jpHariIni} JP`;
  document.getElementById("statTotalJadwalMinggu").textContent = `${totalLapangan} JP`;
  document.getElementById("statTotalSK").textContent = `${totalSK} JP`;

  renderJadwalPribadi(data);
  renderTugasTambahanDanPerbandingan(tugasSK, tugasLapangan, dataWali);
}

function renderJadwalPribadi(data) {
  const container = document.getElementById("jadwalGuruContainer");
  const hariUrutan = ["SENIN", "SELASA", "RABU", "KAMIS", "JUMAT", "SABTU"];
  const hariIni = getHariIniIndonesia();

  const hariTampil = activeHariFilter === "SEMUA"
    ? hariUrutan
    : [activeHariFilter];

  let html = "";
  hariTampil.forEach(hari => {
    const items = data.jadwalPribadi
      .filter(j => j.hari === hari)
      .sort((a, b) => a.jam_ke - b.jam_ke);

    if (items.length === 0 && activeHariFilter === "SEMUA") return;

    const slotsHtml = items.length > 0
      ? items.map(it => `
          <div class="slot-row">
            <div>
              <div class="slot-jam">Jam ke-${it.jam_ke} <span class="slot-waktu">(${it.waktu})</span></div>
              <div class="slot-mapel">[${it.kode_mapel}] ${it.nama_mapel}</div>
            </div>
            <div class="slot-kelas">${it.rombel}</div>
          </div>
        `).join("")
      : `<p style="font-size:0.82rem; color:#64748b;">Tidak ada jadwal mengajar pada hari ${hari}.</p>`;

    html += `
      <div class="card">
        <div class="day-card-header">
          <span class="day-badge">HARI ${hari} (${items.length} JP)</span>
          ${hari === hariIni ? `<span class="day-today">Hari Ini</span>` : ""}
        </div>
        ${slotsHtml}
      </div>
    `;
  });

  container.innerHTML = html || `
    <div class="card" style="text-align:center; padding:20px;">
      <strong>Jadwal masih belum terbaca untuk Kode Guru Anda.</strong>
      <div style="margin-top:10px; padding:10px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; font-size:0.74rem; color:#334155; text-align:left; word-break:break-word;">
        <strong>Diagnostik Data:</strong><br/>${data.infoDebug || "-"}
      </div>
    </div>
  `;
}

function renderTugasTambahanDanPerbandingan(tugasSK, tugasLapangan, dataWali) {
  const boxTugas = document.getElementById("listTugasTambahanGuru");
  const sumberTugas = tugasSK || tugasLapangan;
  const listTgs = (sumberTugas && Array.isArray(sumberTugas.tugas_tambahan)) ? sumberTugas.tugas_tambahan : [];

  if (listTgs.length === 0) {
    boxTugas.innerHTML = `<p style="font-size:0.82rem; color:#64748b;">Tidak ada tugas tambahan struktural/khusus pada semester ini.</p>`;
  } else {
    const totalJP = listTgs.reduce((a, t) => a + Number(t.jp || 0), 0);
    boxTugas.innerHTML = listTgs.map((t, i) => `
      <div class="tugas-item">
        <span><strong>${i + 1}. ${t.nama}</strong></span>
        <span class="jp-pill">${t.jp} JP</span>
      </div>
    `).join("") + `
      <div style="text-align:right; font-size:0.82rem; font-weight:800; color:#0f4c81; margin-top:6px;">
        Total Ekuivalensi Tugas Tambahan: ${totalJP} JP
      </div>
    `;
  }

  const boxComp = document.getElementById("perbandinganAlokasiContainer");
  const skRombel = tugasSK?.jp_rombel || {};
  const lapRombel = tugasLapangan?.jp_rombel || {};

  let totalSK = 0;
  let totalLap = 0;
  let rowsHtml = "";

  ROMBEL_KEYS.forEach(r => {
    const vSK = Number(skRombel[r.key] || 0);
    const vLap = Number(lapRombel[r.key] || 0);
    if (vSK === 0 && vLap === 0) return;
    totalSK += vSK;
    totalLap += vLap;
    const beda = vSK !== vLap;
    rowsHtml += `
      <tr class="${beda ? "diff-warn" : ""}">
        <td><strong>${r.label}</strong></td>
        <td class="text-center">${vSK} JP</td>
        <td class="text-center">${vLap} JP</td>
        <td class="text-center">${beda ? (vLap - vSK > 0 ? `+${vLap - vSK}` : `${vLap - vSK}`) : "Sama"}</td>
      </tr>
    `;
  });

  const mapelSK = (tugasSK?.mapel_diampu || []).filter(m => m && m !== "-").join(", ") || "-";
  const mapelLap = (tugasLapangan?.mapel_diampu || []).filter(m => m && m !== "-").join(", ") || "-";

  boxComp.innerHTML = `
    <div style="font-size:0.78rem; margin-bottom:8px; background:#f8fafc; padding:8px; border-radius:8px;">
      <div><strong>Mapel SK (Dapodik):</strong> ${mapelSK}</div>
      <div><strong>Mapel Lapangan:</strong> ${mapelLap}</div>
    </div>
    <table class="comp-table">
      <thead>
        <tr>
          <th>Kelas / Rombel</th>
          <th class="text-center">Versi SK (Dapodik)</th>
          <th class="text-center">Versi Lapangan</th>
          <th class="text-center">Selisih</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml || `<tr><td colspan="4" class="text-center">Belum ada jam tatap muka teralokasi.</td></tr>`}
      </tbody>
      <tfoot>
        <tr style="font-weight:800; background:#f1f5f9;">
          <td>TOTAL TATAP MUKA</td>
          <td class="text-center">${totalSK} JP</td>
          <td class="text-center">${totalLap} JP</td>
          <td class="text-center">${totalLap - totalSK === 0 ? "0" : (totalLap - totalSK > 0 ? `+${totalLap - totalSK}` : totalLap - totalSK)}</td>
        </tr>
      </tfoot>
    </table>
  `;

  const cardWali = document.getElementById("cardGuruWaliContainer");
  const listWali = document.getElementById("listSiswaWaliGuru");
  if (dataWali && Array.isArray(dataWali.siswa_binaan) && dataWali.siswa_binaan.length > 0) {
    cardWali.classList.remove("hidden");
    listWali.innerHTML = dataWali.siswa_binaan.map((s, idx) => `
      <div class="tugas-item">
        <span>${idx + 1}. <strong>${s.nama}</strong> (${s.jk})</span>
        <span class="jp-pill">${s.rombel}</span>
      </div>
    `).join("");
  } else {
    cardWali.classList.add("hidden");
  }
}
