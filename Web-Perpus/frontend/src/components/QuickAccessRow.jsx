import React from 'react';
import { useLanguage } from '../context/LanguageContext';
import {
  FileCheck,
  ShieldCheck,
  BookPlus,
  RotateCw,
  MessageCircle,
  Headphones
} from 'lucide-react';

export default function QuickAccessRow({
  onSelectService,
  onOpenFeedbackModal
}) {
  const { t } = useLanguage();

  // 6 Kartu Layanan Cepat Pemustaka (Shortcut operasional mahasiswa yang tepat di bawah Hero Search)
  const quickItems = [
    {
      id: 'bebas-pustaka',
      title: t('qa_bebaspustaka') || 'Bebas Pustaka Online',
      icon: FileCheck,
      action: () => {
        if (onSelectService) onSelectService('bebas-pustaka');
      }
    },
    {
      id: 'turnitin',
      title: t('qa_turnitin') || 'Uji Kemiripan Turnitin',
      icon: ShieldCheck,
      action: () => {
        if (onSelectService) onSelectService('turnitin');
      }
    },
    {
      id: 'usulan-buku',
      title: t('qa_usulan') || 'Usulan Pengadaan Buku',
      icon: BookPlus,
      action: () => {
        if (onSelectService) onSelectService('usulan-buku');
      }
    },
    {
      id: 'peminjaman',
      title: t('qa_peminjaman') || 'Layanan Peminjaman Buku',
      icon: RotateCw,
      action: () => {
        if (onSelectService) onSelectService('peminjaman');
      }
    },
    {
      id: 'komentar',
      title: t('qa_feedback') || 'Komentar & Saran',
      icon: MessageCircle,
      action: () => {
        if (onOpenFeedbackModal) onOpenFeedbackModal();
        else if (onSelectService) onSelectService('komentar');
      }
    },
    {
      id: 'bantuan',
      title: t('qa_help') || 'Pusat Bantuan',
      icon: Headphones,
      action: () => {
        if (onSelectService) onSelectService('bantuan');
      }
    }
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 -mt-10 sm:-mt-12 lg:-mt-14 relative z-20">
      {/* 6 White Pill Cards Row (Dinaikkan agar posisinya separuh mengambang di atas batas hero) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-3.5">
        {quickItems.map((item) => {
          const IconComp = item.icon;
          return (
            <div
              key={item.id}
              onClick={item.action}
              className="bg-white rounded-xl shadow-md hover:shadow-xl border border-slate-200/90 hover:border-emerald-400 p-3 sm:p-4 flex flex-col items-center text-center cursor-pointer transition-all duration-300 group hover:-translate-y-1 select-none"
            >
              {/* Green icon container */}
              <div className="w-12 h-12 rounded-lg bg-emerald-50 text-[#047857] flex items-center justify-center mb-2.5 group-hover:bg-[#047857] group-hover:text-white transition-colors shadow-2xs">
                <IconComp className="w-6 h-6 stroke-[2]" />
              </div>

              {/* Title */}
              <span className="text-xs font-bold text-slate-800 group-hover:text-[#047857] transition-colors line-clamp-2 leading-snug">
                {item.title}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
