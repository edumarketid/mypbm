const CACHE_DATA_GURU_KEY = "mypbm_cache_payload_v7";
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

function parseJsonAman(val, fallback) {
  if (val === null || val === undefined) return fallback;
  if (typeof val === "string") {
    try {
      return JSON.parse(val);
    } catch (e) {
      return fallback;
    }
  }
  return val;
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

function ekstrakPetaJpRombel(row) {
  const peta = {};
  ROMBEL_KEYS.forEach(r => { peta[r.key] = 0; });
  if (!row) return peta;

  const jpObj = parseJsonAman(row.jp_rombel, {});
  if (!jpObj || typeof jpObj !== "object") return peta;

  let adaNilaiLangsung = false;
  Object.keys(jpObj).forEach(k => {
    if (k === "_multi_mapel") return;
    const normKey = k.toLowerCase().replace(/\s+/g, "_");
    if (Object.prototype.hasOwnProperty.call(peta, normKey)) {
      const val = Number(jpObj[k] || 0);
      if (val > 0) {
        peta[normKey] = val;
        adaNilaiLangsung = true;
      }
    }
  });

  if (!adaNilaiLangsung && Array.isArray(jpObj._multi_mapel)) {
    jpObj._multi_mapel.forEach(mItem => {
      const subJp = mItem?.jp_rombel || {};
      Object.keys(subJp).forEach(k => {
        const normKey = k.toLowerCase().replace(/\s+/g, "_");
        if (Object.prototype.hasOwnProperty.call(peta, normKey)) {
          peta[normKey] += Number(subJp[k] || 0);
        }
      });
    });
  }

  return peta;
}

function ekstrakDaftarMapelRow(row) {
  if (!row) return "-";
  const arr = [];
  const rawMapel = parseJsonAman(row.mapel_diampu, []);
  if (Array.isArray(rawMapel)) {
    rawMapel.forEach(m => { if (m && m !== "-") arr.push(m.toString().trim()); });
  } else if (typeof rawMapel === "string" && rawMapel !== "-") {
    arr.push(rawMapel.trim());
  }

  const jpObj = parseJsonAman(row.jp_rombel, {});
  if (Array.isArray(jpObj?._multi_mapel)) {
    jpObj._multi_mapel.forEach(mItem => {
      if (mItem?.mapel && mItem.mapel !== "-" && !arr.includes(mItem.mapel.trim())) {
        arr.push(mItem.mapel.trim());
      }
    });
  }
  return arr.length > 0 ? arr.join(", ") : "-";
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
    const [resJadwalAll, resDok] = await Promise.all([
      db.from("sk_jadwal_harian").select("*").order("jam_ke"),
      db.from("sk_dokumen").select("*").order("updated_at", { ascending: false })
    ]);

    if (resJadwalAll.error) throw resJadwalAll.error;
    if (resDok.error) throw resDok.error;

    const allJadwalRows = resJadwalAll.data || [];
    const dokList = resDok.data || [];
    if (dokList.length === 0) {
      statusEl.textContent = "⚠️ Tabel sk_dokumen kosong";
      return;
    }

    let dokAktif = dokList[0];
    let jadwalRowsDb = [];
    if (allJadwalRows.length > 0) {
      for (const d of dokList) {
        const rowsForDok = allJadwalRows.filter(r => r.sk_id === d.id);
        if (rowsForDok.length > 0) {
          dokAktif = d;
          jadwalRowsDb = rowsForDok;
          break;
        }
      }
      if (jadwalRowsDb.length === 0) jadwalRowsDb = allJadwalRows;
    }

    const skId = dokAktif.id;

    const [resTugas, resWali, resPiket] = await Promise.all([
      db.from("sk_pembagian_tugas").select("*").eq("sk_id", skId).order("urutan", { ascending: true }),
      db.from("sk_guru_wali").select("*").eq("sk_id", skId),
      db.from("sk_piket").select("*").eq("sk_id", skId).order("urutan_hari", { ascending: true })
    ]);

    if (resTugas.error) throw resTugas.error;

    const allTugas = resTugas.data || [];
    const namaKey = normalisasiNama(session.nama_guru);
    const nipClean = (session.nip || "").replace(/\s+/g, "");

    const matchGuru = (row) => {
      if (!row) return false;
      if (typeof row === "string") {
        const rNama = normalisasiNama(row);
        return rNama === namaKey || (namaKey.length >= 6 && rNama.includes(namaKey));
      }
      const rowNip = (row.nip || "").replace(/\s+/g, "");
      if (nipClean && rowNip && nipClean === rowNip) return true;
      const rowNama = normalisasiNama(row.nama_guru || row.nama);
      return rowNama === namaKey ||
        (namaKey.length >= 6 && rowNama.includes(namaKey)) ||
        (rowNama.length >= 6 && namaKey.includes(rowNama));
    };

    const listSK = allTugas.filter(t => (t.mode_data || "SK") === "SK");
    const listLap = allTugas.filter(t => t.mode_data === "LAPANGAN");

    const tugasSK = listSK.find(matchGuru) || null;
    const tugasLapangan = listLap.find(matchGuru) || null;

    let kodeGuruValid = null;
    if (tugasLapangan) {
      const idxLap = listLap.findIndex(t => t.id === tugasLapangan.id);
      kodeGuruValid = Number(tugasLapangan.kode_guru || tugasLapangan.urutan || (idxLap + 1));
    } else if (tugasSK) {
      const idxSK = listSK.findIndex(t => t.id === tugasSK.id);
      kodeGuruValid = Number(tugasSK.kode_guru || tugasSK.urutan || (idxSK + 1));
    }

    const jadwalPribadi = [];
    jadwalRowsDb.forEach(row => {
      const slots = parseJsonAman(row.slots, {});
      Object.keys(slots).forEach(rawKey => {
        const rombelInfo = ROMBEL_KEYS.find(r => r.key.toLowerCase() === rawKey.toLowerCase());
        const labelRombel = rombelInfo ? rombelInfo.label : rawKey.toUpperCase().replace("_", " ");
        const parsedItems = ekstrakItemSelRombel(slots[rawKey]);

        parsedItems.forEach(item => {
          if (kodeGuruValid && item.kode_guru === kodeGuruValid) {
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

    const jadwalPiketGuru = [];
    const piketRows = (!resPiket.error && Array.isArray(resPiket.data)) ? resPiket.data : [];

    piketRows.forEach(pRow => {
      const hariPiket = (pRow.hari || "").toUpperCase().trim();
      const daftarAnggota = parseJsonAman(pRow.anggota, []);
      if (Array.isArray(daftarAnggota)) {
        const ketemu = daftarAnggota.find(a => matchGuru(a));
        if (ketemu && hariPiket) {
          const peran = (typeof ketemu === "object" && (ketemu.jabatan || ketemu.peran || ketemu.tugas))
            ? (ketemu.jabatan || ketemu.peran || ketemu.tugas)
            : "Petugas Piket Harian";
          jadwalPiketGuru.push({
            hari: hariPiket,
            urutan_hari: Number(pRow.urutan_hari || 99),
            keterangan: peran
          });
        }
      }
    });

    currentGuruData = {
      dokumen: dokAktif,
      tugasSK,
      tugasLapangan,
      kodeGuruLapangan: kodeGuruValid,
      jadwalPribadi,
      dataWali,
      jadwalPiketGuru
    };

    localStorage.setItem(cacheKey, JSON.stringify(currentGuruData));
    renderSemuaTampilanGuru(currentGuruData);
    statusEl.textContent = "🟢 Tersinkron dengan Jadwal Kurikulum";
  } catch (err) {
    console.error("Error muatDataJadwalDanTugasGuru:", err);
    statusEl.textContent = "🔴 Error: " + err.message;
  }
}

function renderSemuaTampilanGuru(data) {
  const { dokumen, tugasSK, tugasLapangan, kodeGuruLapangan, jadwalPribadi, dataWali, jadwalPiketGuru } = data;

  document.getElementById("badgePeriodeAktif").textContent =
    `Semester ${dokumen.semester} TA ${dokumen.tahun_ajaran}`;
  document.getElementById("profNomorSK").textContent = dokumen.nomor_sk || "-";
  document.getElementById("kodeGuruBadge").textContent =
    kodeGuruLapangan ? `Kode Guru: #${kodeGuruLapangan}` : "Kode Guru: -";

  const hariIni = getHariIniIndonesia();
  const jpHariIni = jadwalPribadi.filter(j => j.hari === hariIni).length;

  const petaLap = ekstrakPetaJpRombel(tugasLapangan);
  const petaSK = ekstrakPetaJpRombel(tugasSK);

  const totalLapangan = ROMBEL_KEYS.reduce((s, r) => s + petaLap[r.key], 0) || jadwalPribadi.length;
  const totalSK = ROMBEL_KEYS.reduce((s, r) => s + petaSK[r.key], 0);

  document.getElementById("statJamHariIni").textContent = `${jpHariIni} JP`;
  document.getElementById("statTotalJadwalMinggu").textContent = `${totalLapangan} JP`;
  document.getElementById("statTotalSK").textContent = `${totalSK} JP`;

  renderJadwalPribadi(data);
  renderTugasTambahanDanPerbandingan(tugasSK, tugasLapangan, dataWali, jadwalPiketGuru);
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

    const piketHariIni = (data.jadwalPiketGuru || []).find(p => p.hari === hari);

    if (items.length === 0 && !piketHariIni && activeHariFilter === "SEMUA") return;

    const badgePiketHtml = piketHariIni
      ? `<div style="background:#fef3c7; color:#92400e; border-left:4px solid #f59e0b; padding:7px 10px; border-radius:8px; font-size:0.8rem; font-weight:700; margin-bottom:8px;">
           🛡️ Tugas Piket Harian (${piketHariIni.keterangan})
         </div>`
      : "";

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
      : (piketHariIni ? "" : `<p style="font-size:0.82rem; color:#64748b;">Tidak ada jadwal mengajar pada hari ${hari}.</p>`);

    html += `
      <div class="card">
        <div class="day-card-header">
          <span class="day-badge">HARI ${hari} (${items.length} JP)</span>
          ${hari === hariIni ? `<span class="day-today">Hari Ini</span>` : ""}
        </div>
        ${badgePiketHtml}
        ${slotsHtml}
      </div>
    `;
  });

  container.innerHTML = html || `
    <div class="card" style="text-align:center; padding:20px;">
      <strong>Belum ada jadwal mengajar terplot untuk Kode Guru #${data.kodeGuruLapangan || "-"}.</strong>
    </div>
  `;
}

function ekstrakDaftarTugasTambahan(row) {
  if (!row) return [];
  const hasil = [];

  const tambahkanItem = (namaRaw, jpRaw) => {
    const nama = (namaRaw || "").toString().trim();
    if (!nama || nama === "-" || nama.toLowerCase() === "tidak ada") return;
    const jp = Number(jpRaw || 0);
    const idxAda = hasil.findIndex(h => h.nama.toLowerCase() === nama.toLowerCase());
    if (idxAda === -1) {
      hasil.push({ nama, jp });
    } else if (jp > hasil[idxAda].jp) {
      hasil[idxAda].jp = jp;
    }
  };

  const parsed = parseJsonAman(row.tugas_tambahan, row.tugas_tambahan);
  if (Array.isArray(parsed)) {
    parsed.forEach(item => {
      if (typeof item === "string") {
        item.split(/[\n;,]+/).forEach(part => tambahkanItem(part, 0));
      } else if (item && typeof item === "object") {
        const nama = item.nama || item.tugas || item.uraian || item.jenis || item.jabatan || "";
        const jp = item.jp ?? item.jam ?? item.ekuivalen ?? item.jumlah_jp ?? 0;
        tambahkanItem(nama, jp);
      }
    });
  } else if (typeof parsed === "string") {
    parsed.split(/[\n;,]+/).forEach(part => tambahkanItem(part, row.jp_tambahan_manual || 0));
  }

  if (row.keterangan && row.keterangan.trim() !== "-" && row.keterangan.trim().length > 2) {
    tambahkanItem(row.keterangan.trim(), row.jp_tambahan_manual || 0);
  }

  return hasil;
}

function renderTugasTambahanDanPerbandingan(tugasSK, tugasLapangan, dataWali, jadwalPiketGuru) {
  const boxTugas = document.getElementById("listTugasTambahanGuru");

  const listLap = ekstrakDaftarTugasTambahan(tugasLapangan);
  const listSK = ekstrakDaftarTugasTambahan(tugasSK);
  const gabunganTugas = [...listLap];

  listSK.forEach(tSk => {
    const idx = gabunganTugas.findIndex(g => g.nama.toLowerCase() === tSk.nama.toLowerCase());
    if (idx === -1) {
      gabunganTugas.push(tSk);
    } else if (gabunganTugas[idx].jp === 0 && tSk.jp > 0) {
      gabunganTugas[idx].jp = tSk.jp;
    }
  });

  if (gabunganTugas.length === 0) {
    boxTugas.innerHTML = `<p style="font-size:0.82rem; color:#64748b;">Tidak ada tugas tambahan struktural/khusus pada semester ini.</p>`;
  } else {
    const totalJP = gabunganTugas.reduce((a, t) => a + Number(t.jp || 0), 0);
    boxTugas.innerHTML = gabunganTugas.map((t, i) => `
      <div class="tugas-item">
        <span><strong>${i + 1}. ${t.nama}</strong></span>
        <span class="jp-pill">${t.jp > 0 ? `${t.jp} JP` : "Tugas Lapangan"}</span>
      </div>
    `).join("") + (totalJP > 0 ? `
      <div style="text-align:right; font-size:0.82rem; font-weight:800; color:#0f4c81; margin-top:6px;">
        Total Ekuivalensi Tugas Tambahan: ${totalJP} JP
      </div>
    ` : "");
  }

  const boxPiket = document.getElementById("listJadwalPiketGuru");
  if (boxPiket) {
    const piketSorted = [...(jadwalPiketGuru || [])].sort(
      (a, b) => a.urutan_hari - b.urutan_hari
    );

    if (piketSorted.length === 0) {
      boxPiket.innerHTML = `<p style="font-size:0.82rem; color:#64748b;">Tidak terjadwal sebagai petugas piket harian pada semester ini.</p>`;
    } else {
      boxPiket.innerHTML = piketSorted.map((p, idx) => `
        <div class="tugas-item">
          <span><strong>${idx + 1}. Hari ${p.hari}</strong></span>
          <span class="jp-pill" style="background:#fef3c7; color:#92400e;">${p.keterangan}</span>
        </div>
      `).join("");
    }
  }

  const boxComp = document.getElementById("perbandinganAlokasiContainer");
  const skRombel = ekstrakPetaJpRombel(tugasSK);
  const lapRombel = ekstrakPetaJpRombel(tugasLapangan);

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

  const mapelSK = ekstrakDaftarMapelRow(tugasSK);
  const mapelLap = ekstrakDaftarMapelRow(tugasLapangan);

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
  const siswaBinaan = parseJsonAman(dataWali?.siswa_binaan, []);
  if (Array.isArray(siswaBinaan) && siswaBinaan.length > 0) {
    cardWali.classList.remove("hidden");
    listWali.innerHTML = siswaBinaan.map((s, idx) => `
      <div class="tugas-item">
        <span>${idx + 1}. <strong>${s.nama}</strong> (${s.jk})</span>
        <span class="jp-pill">${s.rombel}</span>
      </div>
    `).join("");
  } else {
    cardWali.classList.add("hidden");
  }
}
