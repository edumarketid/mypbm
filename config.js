const SUPABASE_URL = "https://nbwpnhshhpfqtmbwewgk.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5id3BuaHNoaHBmcXRtYndld2drIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI0MTQ1ODUsImV4cCI6MjEwNzk5MDU4NX0.2Ah6o8svWPMDEI1O3zOxytNyqBIjED7GXTxowNm1Ai4";

const APP_INFO = {
  nama_aplikasi: "MyPBM SMKN 1 Wakatobi",
  sub_judul: "Portal Jadwal Mengajar & Beban Tugas Guru",
  sekolah: "SMK Negeri 1 Wakatobi",
  default_password: "123456"
};

const ROMBEL_KEYS = [
  { key: "x_tkr", label: "X TKR" },
  { key: "x_tkj", label: "X TKJ" },
  { key: "x_phl", label: "X PHL" },
  { key: "x_appl", label: "X APPL" },
  { key: "xi_tkr", label: "XI TKR" },
  { key: "xi_tkj", label: "XI TKJ" },
  { key: "xi_phl", label: "XI PHL" },
  { key: "xi_appl", label: "XI APPL" },
  { key: "xii_tkr", label: "XII TKR" },
  { key: "xii_tkj", label: "XII TKJ" },
  { key: "xii_phl", label: "XII PHL" },
  { key: "xii_appl", label: "XII APPL" }
];

const MASTER_KODE_MAPEL = [
  { kode: "A", nama: "Pendidikan Agama Islam dan Budi Pekerti" },
  { kode: "B", nama: "Pendidikan Pancasila" },
  { kode: "C", nama: "Bahasa Indonesia" },
  { kode: "D", nama: "Matematika" },
  { kode: "E", nama: "Sejarah" },
  { kode: "F", nama: "Bahasa Inggris" },
  { kode: "G", nama: "Seni Rupa" },
  { kode: "H", nama: "Muatan Lokal Potensi Daerah" },
  { kode: "I", nama: "Pendidikan Jasmani Olahraga dan Kesehatan" },
  { kode: "J", nama: "Informatika" },
  { kode: "K", nama: "Projek Ilmu Pengetahuan Alam dan Sosial (IPAS)" },
  { kode: "L", nama: "Kreativitas, Inovasi dan Kewirausahaan (KIK)" },
  { kode: "M", nama: "Dasar-Dasar Teknik Otomotif" },
  { kode: "N", nama: "Dasar-Dasar TJKT" },
  { kode: "O", nama: "Dasar-Dasar Agribisnis Perikanan" },
  { kode: "P", nama: "Dasar-Dasar Perhotelan" },
  { kode: "Q", nama: "Teknik Kendaraan Ringan Fase F" },
  { kode: "R", nama: "Teknik Komputer dan Jaringan Fase F" },
  { kode: "S", nama: "Agribisnis Perikanan Air Payau & Laut Fase F" },
  { kode: "T", nama: "Perhotelan Fase F" },
  { kode: "U", nama: "Fisika (Mapel Pilihan)" },
  { kode: "V", nama: "Biologi (Mapel Pilihan)" },
  { kode: "W", nama: "Bahasa Indonesia Tingkat Lanjut (Mapel Pilihan)" },
  { kode: "X", nama: "Bimbingan dan Konseling (Bimbingan Klasikal)" },
  { kode: "Y", nama: "Praktek Kerja Lapangan (Pembimbingan Laporan/Evaluasi)" }
];
