import React from 'react';

interface TallyVisualProps {
  count: number;
  strokeColor?: string;
  slashColor?: string;
  size?: 'sm' | 'md' | 'lg';
}

/**
 * نمایش برداری (SVG) واقعی چوب‌خط‌ها: هر بسته شامل ۴ خط عمودی و ۱ خط مورب روی آن‌هاست
 */
export const TallyVisual: React.FC<TallyVisualProps> = ({
  count,
  strokeColor = '#1E293B',
  slashColor = '#DC2626',
  size = 'md',
}) => {
  const safeCount = Math.max(0, Math.min(50, Math.floor(count)));
  const bundles = Math.floor(safeCount / 5);
  const remainder = safeCount % 5;

  const h = size === 'sm' ? 32 : size === 'lg' ? 54 : 42;
  const bundleW = size === 'sm' ? 34 : size === 'lg' ? 54 : 44;
  const gap = size === 'sm' ? 6 : 10;
  const strokeW = size === 'sm' ? 2.5 : size === 'lg' ? 4 : 3;

  return (
    <div className="inline-flex flex-wrap items-center justify-center gap-2 sm:gap-3" dir="ltr" aria-label={`${safeCount} چوب‌خط`}>
      {Array.from({ length: bundles }).map((_, bIdx) => (
        <svg key={`b-${bIdx}`} width={bundleW} height={h} viewBox="0 0 44 42" aria-hidden="true">
          <line x1="8" y1="6" x2="8" y2="36" stroke={strokeColor} strokeWidth={strokeW} strokeLinecap="round" />
          <line x1="17" y1="6" x2="17" y2="36" stroke={strokeColor} strokeWidth={strokeW} strokeLinecap="round" />
          <line x1="26" y1="6" x2="26" y2="36" stroke={strokeColor} strokeWidth={strokeW} strokeLinecap="round" />
          <line x1="35" y1="6" x2="35" y2="36" stroke={strokeColor} strokeWidth={strokeW} strokeLinecap="round" />
          <line x1="3" y1="33" x2="41" y2="9" stroke={slashColor} strokeWidth={strokeW + 0.5} strokeLinecap="round" />
        </svg>
      ))}
      {remainder > 0 && (
        <svg width={remainder * gap + 8} height={h} viewBox={`0 0 ${remainder * 10 + 8} 42`} aria-hidden="true">
          {Array.from({ length: remainder }).map((_, rIdx) => (
            <line
              key={`r-${rIdx}`}
              x1={rIdx * 10 + 6}
              y1="6"
              x2={rIdx * 10 + 6}
              y2="36"
              stroke={strokeColor}
              strokeWidth={strokeW}
              strokeLinecap="round"
            />
          ))}
        </svg>
      )}
    </div>
  );
};

interface CurriculumVisualProps {
  lessonId: string;
}

/**
 * تصاویر آموزشی برداری (SVG) منطبق با کتاب ریاضی سوم ابتدایی ایران
 */
export const CurriculumVisual: React.FC<CurriculumVisualProps> = ({ lessonId }) => {
  switch (lessonId) {
    case 'pat_l1':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center overflow-x-auto">
          <svg width="360" height="88" viewBox="0 0 360 88" className="max-w-full h-auto" aria-label="محور اعداد با پرش‌های پنج‌تایی">
            <line x1="24" y1="58" x2="336" y2="58" stroke="#475569" strokeWidth="3" strokeLinecap="round" />
            {[0, 5, 10, 15, 20, 25].map((num, idx) => {
              const x = 35 + idx * 58;
              const fa = num.toLocaleString('fa-IR');
              return (
                <g key={num}>
                  <line x1={x} y1="52" x2={x} y2="64" stroke="#334155" strokeWidth="2.5" />
                  <text x={x} y="80" fontSize="13" fontWeight="bold" fill="#1E293B" textAnchor="middle">{fa}</text>
                  {idx < 5 && (
                    <g>
                      <path
                        d={`M ${x} 52 Q ${x + 29} 16 ${x + 58} 52`}
                        fill="none"
                        stroke="#F59E0B"
                        strokeWidth="2.5"
                        strokeDasharray="4 2"
                      />
                      <text x={x + 29} y="25" fontSize="11" fontWeight="bold" fill="#B45309" textAnchor="middle">+۵</text>
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      );

    case 'pat_l2':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center">
          <svg width="160" height="140" viewBox="0 0 160 140" aria-label="ساعت عقربه‌ای نشان‌دهنده ساعت چهار و ربع">
            <circle cx="80" cy="70" r="56" fill="#FFFBEB" stroke="#D97706" strokeWidth="4" />
            <circle cx="80" cy="70" r="4" fill="#1E293B" />
            <text x="80" y="30" fontSize="13" fontWeight="bold" fill="#1E293B" textAnchor="middle">۱۲</text>
            <text x="122" y="75" fontSize="13" fontWeight="bold" fill="#1E293B" textAnchor="middle">۳</text>
            <text x="80" y="117" fontSize="13" fontWeight="bold" fill="#1E293B" textAnchor="middle">۶</text>
            <text x="38" y="75" fontSize="13" fontWeight="bold" fill="#1E293B" textAnchor="middle">۹</text>
            <line x1="80" y1="70" x2="105" y2="85" stroke="#1E293B" strokeWidth="4" strokeLinecap="round" />
            <line x1="80" y1="70" x2="112" y2="70" stroke="#DC2626" strokeWidth="2.5" strokeLinecap="round" />
            <text x="80" y="136" fontSize="11" fontWeight="bold" fill="#92400E" textAnchor="middle">۴:۱۵ = ۱۶:۱۵</text>
          </svg>
        </div>
      );

    case 'pat_l5':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center">
          <svg width="340" height="84" viewBox="0 0 340 84" className="max-w-full h-auto" aria-label="تعداد روزهای ماه‌های سال شمسی">
            <rect x="6" y="10" width="106" height="62" rx="12" fill="#ECFDF5" stroke="#10B981" strokeWidth="2" />
            <text x="59" y="34" fontSize="12" fontWeight="bold" fill="#065F46" textAnchor="middle">۶ ماه اول</text>
            <text x="59" y="56" fontSize="14" fontWeight="bold" fill="#047857" textAnchor="middle">۳۱ روز</text>

            <rect x="118" y="10" width="106" height="62" rx="12" fill="#FFFBEB" stroke="#F59E0B" strokeWidth="2" />
            <text x="171" y="34" fontSize="12" fontWeight="bold" fill="#92400E" textAnchor="middle">۵ ماه بعدی</text>
            <text x="171" y="56" fontSize="14" fontWeight="bold" fill="#B45309" textAnchor="middle">۳۰ روز</text>

            <rect x="230" y="10" width="104" height="62" rx="12" fill="#EEF2FF" stroke="#6366F1" strokeWidth="2" />
            <text x="282" y="34" fontSize="12" fontWeight="bold" fill="#3730A3" textAnchor="middle">اسفند</text>
            <text x="282" y="56" fontSize="13" fontWeight="bold" fill="#4338CA" textAnchor="middle">۲۹ یا ۳۰ روز</text>
          </svg>
        </div>
      );

    case 'pv_l1':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center">
          <svg width="320" height="86" viewBox="0 0 320 86" className="max-w-full h-auto" aria-label="جدول ارزش مکانی عدد ۴۳۵۲">
            {[
              { label: 'هزارگان', digit: '۴', val: '۴۰۰۰', bg: '#EDE9FE', border: '#7C3AED', text: '#4C1D95' },
              { label: 'صدگان', digit: '۳', val: '۳۰۰', bg: '#DBEAFE', border: '#2563EB', text: '#1E3A8A' },
              { label: 'دهگان', digit: '۵', val: '۵۰', bg: '#D1FAE5', border: '#059669', text: '#064E3B' },
              { label: 'یکان', digit: '۲', val: '۲', bg: '#FEF3C7', border: '#D97706', text: '#78350F' },
            ].map((col, i) => (
              <g key={col.label} transform={`translate(${8 + i * 78}, 6)`}>
                <rect width="72" height="74" rx="10" fill={col.bg} stroke={col.border} strokeWidth="2" />
                <text x="36" y="20" fontSize="11" fontWeight="bold" fill={col.text} textAnchor="middle">{col.label}</text>
                <text x="36" y="47" fontSize="22" fontWeight="bold" fill={col.text} textAnchor="middle">{col.digit}</text>
                <text x="36" y="65" fontSize="10" fontWeight="bold" fill={col.border} textAnchor="middle">{col.val}</text>
              </g>
            ))}
          </svg>
        </div>
      );

    case 'frc_l1':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center">
          <svg width="260" height="70" viewBox="0 0 260 70" className="max-w-full h-auto" aria-label="نمایش کسر سه‌چهارم روی نوار مستطیلی">
            {[0, 1, 2, 3].map((i) => (
              <rect
                key={i}
                x={20 + i * 55}
                y={12}
                width={52}
                height={32}
                rx="4"
                fill={i < 3 ? '#10B981' : '#F1F5F9'}
                stroke="#0F172A"
                strokeWidth="2"
              />
            ))}
            <text x="130" y="62" fontSize="13" fontWeight="bold" fill="#065F46" textAnchor="middle">۳ قسمت رنگی از ۴ قسمت مساوی = ۳/۴</text>
          </svg>
        </div>
      );

    case 'frc_l2':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center">
          <svg width="320" height="74" viewBox="0 0 320 74" className="max-w-full h-auto" aria-label="محور کسرها بین صفر و یک">
            <line x1="30" y1="36" x2="290" y2="36" stroke="#334155" strokeWidth="3" strokeLinecap="round" />
            {[
              { x: 30, lbl: '۰' },
              { x: 95, lbl: '۱/۴' },
              { x: 160, lbl: '۲/۴ = ۱/۲' },
              { x: 225, lbl: '۳/۴' },
              { x: 290, lbl: '۱' },
            ].map((p) => (
              <g key={p.lbl}>
                <circle cx={p.x} cy={36} r={5} fill="#0D9488" />
                <text x={p.x} y={60} fontSize="12" fontWeight="bold" fill="#115E59" textAnchor="middle">{p.lbl}</text>
              </g>
            ))}
          </svg>
        </div>
      );

    case 'mul_l1':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center">
          <svg width="300" height="78" viewBox="0 0 300 78" className="max-w-full h-auto" aria-label="سه دسته پنج‌تایی برابر با پانزده">
            {[0, 1, 2].map((g) => (
              <g key={g} transform={`translate(${14 + g * 94}, 10)`}>
                <rect width="84" height="58" rx="14" fill="#F3E8FF" stroke="#9333EA" strokeWidth="2" />
                <circle cx="20" cy="22" r="6" fill="#A855F7" />
                <circle cx="42" cy="22" r="6" fill="#A855F7" />
                <circle cx="64" cy="22" r="6" fill="#A855F7" />
                <circle cx="31" cy="40" r="6" fill="#A855F7" />
                <circle cx="53" cy="40" r="6" fill="#A855F7" />
              </g>
            ))}
          </svg>
        </div>
      );

    case 'mul_l2':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center">
          <svg width="320" height="78" viewBox="0 0 320 78" className="max-w-full h-auto" aria-label="تقسیم سیزده گردو بین چهار دسته مساوی با باقی‌مانده یک">
            {[0, 1, 2, 3].map((g) => (
              <g key={g} transform={`translate(${8 + g * 66}, 10)`}>
                <rect width="58" height="52" rx="12" fill="#ECFDF5" stroke="#059669" strokeWidth="2" />
                <circle cx="18" cy="24" r="5" fill="#10B981" />
                <circle cx="40" cy="24" r="5" fill="#10B981" />
                <circle cx="29" cy="40" r="5" fill="#10B981" />
              </g>
            ))}
            <circle cx="294" cy="36" r="7" fill="#F59E0B" stroke="#B45309" strokeWidth="2" />
            <text x="294" y="64" fontSize="10" fontWeight="bold" fill="#92400E" textAnchor="middle">باقی‌مانده: ۱</text>
          </svg>
        </div>
      );

    case 'pa_l1':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center">
          <svg width="240" height="106" viewBox="0 0 240 106" aria-label="محیط مستطیل برابر با دور تا دور شکل">
            <rect x="44" y="24" width="152" height="58" fill="#FFF1F2" stroke="#E11D48" strokeWidth="4" strokeDasharray="8 4" />
            <text x="120" y="17" fontSize="12" fontWeight="bold" fill="#9F1239" textAnchor="middle">طول = ۸</text>
            <text x="120" y="99" fontSize="12" fontWeight="bold" fill="#9F1239" textAnchor="middle">طول = ۸</text>
            <text x="24" y="57" fontSize="12" fontWeight="bold" fill="#9F1239" textAnchor="middle">۵</text>
            <text x="216" y="57" fontSize="12" fontWeight="bold" fill="#9F1239" textAnchor="middle">۵</text>
            <text x="120" y="57" fontSize="12" fontWeight="bold" fill="#BE123C" textAnchor="middle">محیط = ۲۶</text>
          </svg>
        </div>
      );

    case 'pa_l2':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center">
          <svg width="210" height="96" viewBox="0 0 210 96" aria-label="مساحت مستطیل با کاشی‌های واحد">
            {Array.from({ length: 3 }).map((_, r) =>
              Array.from({ length: 5 }).map((__, c) => (
                <rect
                  key={`${r}-${c}`}
                  x={26 + c * 31}
                  y={10 + r * 24}
                  width={30}
                  height={23}
                  fill="#A7F3D0"
                  stroke="#059669"
                  strokeWidth="1.5"
                />
              ))
            )}
            <text x="105" y="92" fontSize="11" fontWeight="bold" fill="#065F46" textAnchor="middle">۵ × ۳ = ۱۵ کاشی واحد</text>
          </svg>
        </div>
      );

    case 'pa_l3':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center">
          <svg width="340" height="92" viewBox="0 0 340 92" className="max-w-full h-auto" aria-label="انواع زاویه: تند، راست و باز">
            {/* زاویه تند */}
            <g transform="translate(20, 14)">
              <line x1="10" y1="54" x2="72" y2="54" stroke="#1E293B" strokeWidth="3" strokeLinecap="round" />
              <line x1="10" y1="54" x2="54" y2="16" stroke="#1E293B" strokeWidth="3" strokeLinecap="round" />
              <path d="M 32 54 A 22 22 0 0 0 26 40" fill="none" stroke="#10B981" strokeWidth="2.5" />
              <text x="42" y="72" fontSize="11" fontWeight="bold" fill="#065F46" textAnchor="middle">زاویه تند</text>
            </g>
            {/* زاویه راست */}
            <g transform="translate(130, 14)">
              <line x1="16" y1="54" x2="74" y2="54" stroke="#1E293B" strokeWidth="3" strokeLinecap="round" />
              <line x1="16" y1="54" x2="16" y2="10" stroke="#1E293B" strokeWidth="3" strokeLinecap="round" />
              <polyline points="16,40 30,40 30,54" fill="none" stroke="#2563EB" strokeWidth="2.5" />
              <text x="42" y="72" fontSize="11" fontWeight="bold" fill="#1E40AF" textAnchor="middle">زاویه راست (گوشه مربع)</text>
            </g>
            {/* زاویه باز */}
            <g transform="translate(242, 14)">
              <line x1="36" y1="54" x2="86" y2="54" stroke="#1E293B" strokeWidth="3" strokeLinecap="round" />
              <line x1="36" y1="54" x2="4" y2="20" stroke="#1E293B" strokeWidth="3" strokeLinecap="round" />
              <path d="M 56 54 A 20 20 0 0 0 23 39" fill="none" stroke="#E11D48" strokeWidth="2.5" />
              <text x="44" y="72" fontSize="11" fontWeight="bold" fill="#9F1239" textAnchor="middle">زاویه باز</text>
            </g>
          </svg>
        </div>
      );

    case 'reg_l1':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center" dir="ltr">
          <svg width="230" height="118" viewBox="0 0 230 118" aria-label="جمع تکنیکی ستونی ۳۷۶۵ بعلاوه ۲۴۸۳">
            <text x="112" y="20" fontSize="12" fontWeight="bold" fill="#DC2626" textAnchor="middle">۱</text>
            <text x="72" y="20" fontSize="12" fontWeight="bold" fill="#DC2626" textAnchor="middle">۱</text>
            <text x="72" y="46" fontSize="20" fontWeight="bold" fill="#1E293B" textAnchor="middle">۳</text>
            <text x="112" y="46" fontSize="20" fontWeight="bold" fill="#1E293B" textAnchor="middle">۷</text>
            <text x="152" y="46" fontSize="20" fontWeight="bold" fill="#1E293B" textAnchor="middle">۶</text>
            <text x="192" y="46" fontSize="20" fontWeight="bold" fill="#1E293B" textAnchor="middle">۵</text>

            <text x="34" y="76" fontSize="20" fontWeight="bold" fill="#0284C7" textAnchor="middle">+</text>
            <text x="72" y="76" fontSize="20" fontWeight="bold" fill="#1E293B" textAnchor="middle">۲</text>
            <text x="112" y="76" fontSize="20" fontWeight="bold" fill="#1E293B" textAnchor="middle">۴</text>
            <text x="152" y="76" fontSize="20" fontWeight="bold" fill="#1E293B" textAnchor="middle">۸</text>
            <text x="192" y="76" fontSize="20" fontWeight="bold" fill="#1E293B" textAnchor="middle">۳</text>

            <line x1="22" y1="86" x2="210" y2="86" stroke="#334155" strokeWidth="2.5" />
            <text x="72" y="110" fontSize="20" fontWeight="bold" fill="#059669" textAnchor="middle">۶</text>
            <text x="112" y="110" fontSize="20" fontWeight="bold" fill="#059669" textAnchor="middle">۲</text>
            <text x="152" y="110" fontSize="20" fontWeight="bold" fill="#059669" textAnchor="middle">۴</text>
            <text x="192" y="110" fontSize="20" fontWeight="bold" fill="#059669" textAnchor="middle">۸</text>
          </svg>
        </div>
      );

    case 'reg_l2':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center" dir="ltr">
          <svg width="230" height="118" viewBox="0 0 230 118" aria-label="تفریق تکنیکی ستونی ۵۰۰۰ منهای ۲۳۴۵">
            <text x="72" y="20" fontSize="12" fontWeight="bold" fill="#DC2626" textAnchor="middle">۴</text>
            <text x="112" y="20" fontSize="12" fontWeight="bold" fill="#DC2626" textAnchor="middle">۹</text>
            <text x="152" y="20" fontSize="12" fontWeight="bold" fill="#DC2626" textAnchor="middle">۹</text>
            <text x="192" y="20" fontSize="12" fontWeight="bold" fill="#DC2626" textAnchor="middle">۱۰</text>

            <text x="72" y="46" fontSize="20" fontWeight="bold" fill="#94A3B8" textAnchor="middle">۵</text>
            <text x="112" y="46" fontSize="20" fontWeight="bold" fill="#94A3B8" textAnchor="middle">۰</text>
            <text x="152" y="46" fontSize="20" fontWeight="bold" fill="#94A3B8" textAnchor="middle">۰</text>
            <text x="192" y="46" fontSize="20" fontWeight="bold" fill="#94A3B8" textAnchor="middle">۰</text>

            <text x="34" y="76" fontSize="20" fontWeight="bold" fill="#DC2626" textAnchor="middle">−</text>
            <text x="72" y="76" fontSize="20" fontWeight="bold" fill="#1E293B" textAnchor="middle">۲</text>
            <text x="112" y="76" fontSize="20" fontWeight="bold" fill="#1E293B" textAnchor="middle">۳</text>
            <text x="152" y="76" fontSize="20" fontWeight="bold" fill="#1E293B" textAnchor="middle">۴</text>
            <text x="192" y="76" fontSize="20" fontWeight="bold" fill="#1E293B" textAnchor="middle">۵</text>

            <line x1="22" y1="86" x2="210" y2="86" stroke="#334155" strokeWidth="2.5" />
            <text x="72" y="110" fontSize="20" fontWeight="bold" fill="#059669" textAnchor="middle">۲</text>
            <text x="112" y="110" fontSize="20" fontWeight="bold" fill="#059669" textAnchor="middle">۶</text>
            <text x="152" y="110" fontSize="20" fontWeight="bold" fill="#059669" textAnchor="middle">۵</text>
            <text x="192" y="110" fontSize="20" fontWeight="bold" fill="#059669" textAnchor="middle">۵</text>
          </svg>
        </div>
      );

    case 'sta_l1':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex flex-col items-center gap-2">
          <TallyVisual count={13} size="md" />
          <span className="text-xs font-bold text-slate-700">۲ بسته ۵تایی + ۳ خط تکی = ۱۳</span>
        </div>
      );

    case 'sta_l2':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center">
          <svg width="140" height="120" viewBox="0 0 140 120" aria-label="چرخنده شانس با احتمال بیشتر رنگ آبی">
            <circle cx="70" cy="60" r="46" fill="#3B82F6" stroke="#1E293B" strokeWidth="3" />
            <path d="M 70 60 L 70 14 A 46 46 0 0 1 116 60 Z" fill="#EF4444" stroke="#1E293B" strokeWidth="2" />
            <circle cx="70" cy="60" r="5" fill="#FDE047" stroke="#1E293B" strokeWidth="2" />
            <text x="70" y="118" fontSize="11" fontWeight="bold" fill="#1E3A8A" textAnchor="middle">شانس آبی بیشتر است</text>
          </svg>
        </div>
      );

    case 'pat_l3':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center overflow-x-auto">
          <svg width="360" height="86" viewBox="0 0 360 86" className="max-w-full h-auto" dir="ltr" aria-label="ماشین ورودی خروجی دو مرحله‌ای">
            <rect x="8" y="23" width="44" height="40" rx="10" fill="#FEF3C7" stroke="#D97706" strokeWidth="2.5" />
            <text x="30" y="48" fontSize="16" fontWeight="bold" fill="#92400E" textAnchor="middle">۵</text>
            <line x1="52" y1="43" x2="72" y2="43" stroke="#475569" strokeWidth="2.5" />
            <polygon points="72,38 80,43 72,48" fill="#475569" />

            <rect x="82" y="18" width="54" height="50" rx="12" fill="#EDE9FE" stroke="#7C3AED" strokeWidth="2.5" />
            <text x="109" y="48" fontSize="15" fontWeight="bold" fill="#5B21B6" textAnchor="middle">× ۳</text>
            <line x1="136" y1="43" x2="152" y2="43" stroke="#475569" strokeWidth="2.5" />
            <polygon points="152,38 160,43 152,48" fill="#475569" />

            <rect x="162" y="25" width="42" height="36" rx="8" fill="#F1F5F9" stroke="#64748B" strokeWidth="2" />
            <text x="183" y="48" fontSize="14" fontWeight="bold" fill="#334155" textAnchor="middle">۱۵</text>
            <line x1="204" y1="43" x2="220" y2="43" stroke="#475569" strokeWidth="2.5" />
            <polygon points="220,38 228,43 220,48" fill="#475569" />

            <rect x="230" y="18" width="54" height="50" rx="12" fill="#DBEAFE" stroke="#2563EB" strokeWidth="2.5" />
            <text x="257" y="48" fontSize="15" fontWeight="bold" fill="#1E40AF" textAnchor="middle">+ ۲</text>
            <line x1="284" y1="43" x2="300" y2="43" stroke="#475569" strokeWidth="2.5" />
            <polygon points="300,38 308,43 300,48" fill="#475569" />

            <rect x="310" y="23" width="44" height="40" rx="10" fill="#D1FAE5" stroke="#059669" strokeWidth="2.5" />
            <text x="332" y="48" fontSize="16" fontWeight="bold" fill="#065F46" textAnchor="middle">۱۷</text>
          </svg>
        </div>
      );

    case 'pat_l4':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center overflow-x-auto">
          <svg width="360" height="96" viewBox="0 0 360 96" className="max-w-full h-auto" aria-label="الگوی مثلث‌های چوب‌کبریتی متصل">
            {/* شکل ۱: ۳ چوب‌کبریت */}
            <g transform="translate(18, 12)">
              <polygon points="26,8 4,48 48,48" fill="#FFFBEB" stroke="#B45309" strokeWidth="3.5" strokeLinejoin="round" />
              <circle cx="26" cy="8" r="3" fill="#DC2626" />
              <circle cx="4" cy="48" r="3" fill="#DC2626" />
              <circle cx="48" cy="48" r="3" fill="#DC2626" />
              <text x="26" y="72" fontSize="11" fontWeight="bold" fill="#92400E" textAnchor="middle">شکل ۱: ۳ تا</text>
            </g>
            {/* شکل ۲: ۵ چوب‌کبریت */}
            <g transform="translate(110, 12)">
              <polygon points="24,8 4,48 44,48" fill="#FFFBEB" stroke="#B45309" strokeWidth="3.5" strokeLinejoin="round" />
              <polygon points="24,8 64,8 44,48" fill="#FEF3C7" stroke="#D97706" strokeWidth="3.5" strokeLinejoin="round" />
              <text x="34" y="72" fontSize="11" fontWeight="bold" fill="#92400E" textAnchor="middle">شکل ۲: ۵ تا (+۲)</text>
            </g>
            {/* شکل ۳: ۷ چوب‌کبریت */}
            <g transform="translate(222, 12)">
              <polygon points="24,8 4,48 44,48" fill="#FFFBEB" stroke="#B45309" strokeWidth="3.5" strokeLinejoin="round" />
              <polygon points="24,8 64,8 44,48" fill="#FEF3C7" stroke="#D97706" strokeWidth="3.5" strokeLinejoin="round" />
              <polygon points="64,8 44,48 84,48" fill="#FFFBEB" stroke="#B45309" strokeWidth="3.5" strokeLinejoin="round" />
              <text x="44" y="72" fontSize="11" fontWeight="bold" fill="#92400E" textAnchor="middle">شکل ۳: ۷ تا (+۲)</text>
            </g>
          </svg>
        </div>
      );

    case 'pat_l6':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center">
          <svg width="352" height="92" viewBox="0 0 352 92" className="max-w-full h-auto" aria-label="چهار راهبرد حل مسئله">
            {[
              { x: 6, title: 'رسم شکل', sub: 'کشیدن داستان', bg: '#ECFDF5', border: '#10B981', text: '#065F46' },
              { x: 93, title: 'جدول نظام‌دار', sub: 'نوشتن منظم', bg: '#DBEAFE', border: '#2563EB', text: '#1E3A8A' },
              { x: 180, title: 'الگویابی', sub: 'کشف نظم', bg: '#FEF3C7', border: '#D97706', text: '#92400E' },
              { x: 267, title: 'حدس و آزمایش', sub: 'بررسی و اصلاح', bg: '#F3E8FF', border: '#9333EA', text: '#581C87' },
            ].map((item) => (
              <g key={item.title} transform={`translate(${item.x}, 10)`}>
                <rect width="79" height="70" rx="12" fill={item.bg} stroke={item.border} strokeWidth="2" />
                <text x="39.5" y="34" fontSize="11" fontWeight="bold" fill={item.text} textAnchor="middle">{item.title}</text>
                <text x="39.5" y="54" fontSize="9.5" fill={item.text} textAnchor="middle">{item.sub}</text>
              </g>
            ))}
          </svg>
        </div>
      );

    case 'pv_l2':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center">
          <svg width="340" height="92" viewBox="0 0 340 92" className="max-w-full h-auto" aria-label="محور تقریب عدد ۳۶۷۰ به صدگان نزدیک‌تر ۳۷۰۰">
            <line x1="30" y1="50" x2="310" y2="50" stroke="#475569" strokeWidth="3" strokeLinecap="round" />
            <circle cx="40" cy="50" r="5" fill="#64748B" />
            <text x="40" y="76" fontSize="12" fontWeight="bold" fill="#334155" textAnchor="middle">۳۶۰۰</text>
            <line x1="170" y1="40" x2="170" y2="60" stroke="#94A3B8" strokeWidth="2" strokeDasharray="3 2" />
            <text x="170" y="76" fontSize="11" fill="#64748B" textAnchor="middle">۳۶۵۰</text>
            <circle cx="300" cy="50" r="6" fill="#059669" />
            <text x="300" y="76" fontSize="12" fontWeight="bold" fill="#065F46" textAnchor="middle">۳۷۰۰</text>

            <circle cx="222" cy="50" r="6" fill="#DC2626" />
            <text x="222" y="28" fontSize="12" fontWeight="bold" fill="#B91C1C" textAnchor="middle">۳۶۷۰</text>
            <path d="M 228 40 Q 262 20 294 42" fill="none" stroke="#059669" strokeWidth="2.5" strokeDasharray="4 2" />
            <text x="264" y="16" fontSize="10" fontWeight="bold" fill="#047857" textAnchor="middle">نزدیک‌تر است</text>
          </svg>
        </div>
      );

    case 'pa_l4':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center">
          <svg width="320" height="114" viewBox="0 0 320 114" className="max-w-full h-auto" aria-label="خطوط تقارن مستطیل و مربع">
            {/* مستطیل: ۲ خط تقارن */}
            <g transform="translate(20, 14)">
              <rect x="10" y="12" width="110" height="58" fill="#EFF6FF" stroke="#2563EB" strokeWidth="2.5" />
              <line x1="65" y1="4" x2="65" y2="78" stroke="#DC2626" strokeWidth="2" strokeDasharray="5 3" />
              <line x1="2" y1="41" x2="128" y2="41" stroke="#DC2626" strokeWidth="2" strokeDasharray="5 3" />
              <text x="65" y="94" fontSize="11" fontWeight="bold" fill="#1E40AF" textAnchor="middle">مستطیل: ۲ خط تقارن</text>
            </g>
            {/* مربع: ۴ خط تقارن */}
            <g transform="translate(185, 14)">
              <rect x="24" y="6" width="70" height="70" fill="#ECFDF5" stroke="#059669" strokeWidth="2.5" />
              <line x1="59" y1="0" x2="59" y2="82" stroke="#DC2626" strokeWidth="2" strokeDasharray="4 3" />
              <line x1="16" y1="41" x2="102" y2="41" stroke="#DC2626" strokeWidth="2" strokeDasharray="4 3" />
              <line x1="18" y1="0" x2="100" y2="82" stroke="#F59E0B" strokeWidth="2" strokeDasharray="4 3" />
              <line x1="100" y1="0" x2="18" y2="82" stroke="#F59E0B" strokeWidth="2" strokeDasharray="4 3" />
              <text x="59" y="94" fontSize="11" fontWeight="bold" fill="#065F46" textAnchor="middle">مربع: ۴ خط تقارن</text>
            </g>
          </svg>
        </div>
      );

    case 'pa_l5':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center">
          <svg width="340" height="92" viewBox="0 0 340 92" className="max-w-full h-auto" aria-label="اندازه‌گیری جرم و گنجایش: کیلوگرم، گرم و لیتر">
            {/* ترازو */}
            <g transform="translate(12, 10)">
              <rect width="150" height="72" rx="12" fill="#FFFBEB" stroke="#D97706" strokeWidth="2" />
              <line x1="30" y1="36" x2="120" y2="36" stroke="#78350F" strokeWidth="3" />
              <polygon points="75,36 65,54 85,54" fill="#B45309" />
              <rect x="20" y="16" width="38" height="18" rx="4" fill="#FEF3C7" stroke="#B45309" strokeWidth="1.5" />
              <text x="39" y="29" fontSize="9.5" fontWeight="bold" fill="#78350F" textAnchor="middle">۱ کیلو</text>
              <rect x="86" y="16" width="52" height="18" rx="4" fill="#FEF3C7" stroke="#B45309" strokeWidth="1.5" />
              <text x="112" y="29" fontSize="9.5" fontWeight="bold" fill="#78350F" textAnchor="middle">۱۰۰۰ گرم</text>
              <text x="75" y="66" fontSize="10" fontWeight="bold" fill="#92400E" textAnchor="middle">۱ کیلوگرم = ۱٬۰۰۰ گرم</text>
            </g>
            {/* پیمانه لیتر */}
            <g transform="translate(178, 10)">
              <rect width="150" height="72" rx="12" fill="#EFF6FF" stroke="#2563EB" strokeWidth="2" />
              <rect x="30" y="14" width="32" height="40" rx="4" fill="#93C5FD" stroke="#1D4ED8" strokeWidth="2" />
              <text x="46" y="38" fontSize="9" fontWeight="bold" fill="#1E3A8A" textAnchor="middle">۱ لیتر</text>
              <text x="75" y="38" fontSize="13" fontWeight="bold" fill="#1E3A8A" textAnchor="middle">=</text>
              <rect x="88" y="30" width="22" height="24" rx="3" fill="#BFDBFE" stroke="#2563EB" strokeWidth="1.5" />
              <rect x="114" y="30" width="22" height="24" rx="3" fill="#BFDBFE" stroke="#2563EB" strokeWidth="1.5" />
              <text x="99" y="46" fontSize="8" fontWeight="bold" fill="#1E3A8A" textAnchor="middle">نیم</text>
              <text x="125" y="46" fontSize="8" fontWeight="bold" fill="#1E3A8A" textAnchor="middle">نیم</text>
              <text x="75" y="66" fontSize="10" fontWeight="bold" fill="#1E40AF" textAnchor="middle">۲ نیم‌لیتر = ۱ لیتر</text>
            </g>
          </svg>
        </div>
      );

    case 'reg_l3':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center overflow-x-auto">
          <svg width="360" height="90" viewBox="0 0 360 90" className="max-w-full h-auto" dir="ltr" aria-label="مراحل جمع فرآیندی ۲۳۵۰ بعلاوه ۱۴۲۰">
            {[
              { x: 6, val: '۲۳۵۰', bg: '#F1F5F9', border: '#64748B', text: '#1E293B', step: '+۱۰۰۰' },
              { x: 98, val: '۳۳۵۰', bg: '#DBEAFE', border: '#2563EB', text: '#1E3A8A', step: '+۴۰۰' },
              { x: 190, val: '۳۷۵۰', bg: '#FEF3C7', border: '#D97706', text: '#92400E', step: '+۲۰' },
              { x: 282, val: '۳۷۷۰', bg: '#D1FAE5', border: '#059669', text: '#065F46', step: '' },
            ].map((node, i) => (
              <g key={node.val}>
                <rect x={node.x} y="34" width="66" height="38" rx="10" fill={node.bg} stroke={node.border} strokeWidth="2.5" />
                <text x={node.x + 33} y="58" fontSize="14" fontWeight="bold" fill={node.text} textAnchor="middle">{node.val}</text>
                {i < 3 && (
                  <g>
                    <path d={`M ${node.x + 48} 32 Q ${node.x + 80} 8 ${node.x + 112} 32`} fill="none" stroke="#0284C7" strokeWidth="2" />
                    <text x={node.x + 80} y="16" fontSize="10" fontWeight="bold" fill="#0369A1" textAnchor="middle">{node.step}</text>
                  </g>
                )}
              </g>
            ))}
          </svg>
        </div>
      );

    case 'amul_l1':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center">
          <svg width="340" height="84" viewBox="0 0 340 84" className="max-w-full h-auto" dir="ltr" aria-label="جادوی صفرها در ضرب ۱۰ و ۱۰۰ و ۱۰۰۰">
            {[
              { x: 8, expr: '۷ × ۱۰', res: '۷۰', bg: '#FEF3C7', border: '#D97706', text: '#92400E' },
              { x: 118, expr: '۷ × ۱۰۰', res: '۷۰۰', bg: '#DBEAFE', border: '#2563EB', text: '#1E3A8A' },
              { x: 228, expr: '۷ × ۱۰۰۰', res: '۷۰۰۰', bg: '#EDE9FE', border: '#7C3AED', text: '#4C1D95' },
            ].map((card) => (
              <g key={card.expr} transform={`translate(${card.x}, 10)`}>
                <rect width="104" height="64" rx="12" fill={card.bg} stroke={card.border} strokeWidth="2" />
                <text x="52" y="27" fontSize="13" fontWeight="bold" fill={card.text} textAnchor="middle">{card.expr}</text>
                <text x="52" y="51" fontSize="17" fontWeight="bold" fill={card.border} textAnchor="middle">{card.res}</text>
              </g>
            ))}
          </svg>
        </div>
      );

    case 'amul_l2':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center">
          <svg width="320" height="104" viewBox="0 0 320 104" className="max-w-full h-auto" dir="ltr" aria-label="مدل مساحتی ضرب ۳۴ در ۳">
            <text x="112" y="18" fontSize="12" fontWeight="bold" fill="#1E3A8A" textAnchor="middle">۳۰</text>
            <text x="234" y="18" fontSize="12" fontWeight="bold" fill="#92400E" textAnchor="middle">۴</text>
            <text x="24" y="54" fontSize="14" fontWeight="bold" fill="#334155" textAnchor="middle">× ۳</text>

            <rect x="44" y="24" width="136" height="50" rx="6" fill="#DBEAFE" stroke="#2563EB" strokeWidth="2.5" />
            <text x="112" y="45" fontSize="12" fontWeight="bold" fill="#1E3A8A" textAnchor="middle">۳۰ × ۳ = ۹۰</text>
            <text x="112" y="64" fontSize="11" fill="#1D4ED8" textAnchor="middle">بخش دهگان</text>

            <rect x="184" y="24" width="100" height="50" rx="6" fill="#FEF3C7" stroke="#D97706" strokeWidth="2.5" />
            <text x="234" y="45" fontSize="12" fontWeight="bold" fill="#92400E" textAnchor="middle">۴ × ۳ = ۱۲</text>
            <text x="234" y="64" fontSize="11" fill="#B45309" textAnchor="middle">بخش یکان</text>

            <text x="164" y="96" fontSize="13" fontWeight="bold" fill="#065F46" textAnchor="middle">۳۴ × ۳ = ۹۰ + ۱۲ = ۱۰۲</text>
          </svg>
        </div>
      );

    case 'frc_l3':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center">
          <svg width="300" height="106" viewBox="0 0 300 106" className="max-w-full h-auto" aria-label="کسرهای مساوی یک‌دوم، دو‌چهارم و چهار‌هشتم">
            {[0, 1].map((i) => (
              <rect key={`r1-${i}`} x={20 + i * 130} y={8} width={128} height={22} rx="4" fill={i === 0 ? '#10B981' : '#F1F5F9'} stroke="#0F172A" strokeWidth="1.5" />
            ))}
            <text x="150" y="23" fontSize="11" fontWeight="bold" fill="#0F172A" textAnchor="middle">۱/۲</text>

            {[0, 1, 2, 3].map((i) => (
              <rect key={`r2-${i}`} x={20 + i * 65} y={38} width={63} height={22} rx="4" fill={i < 2 ? '#34D399' : '#F1F5F9'} stroke="#0F172A" strokeWidth="1.5" />
            ))}
            <text x="150" y="53" fontSize="11" fontWeight="bold" fill="#0F172A" textAnchor="middle">۲/۴</text>

            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <rect key={`r3-${i}`} x={20 + i * 32.5} y={68} width={30.5} height={22} rx="3" fill={i < 4 ? '#6EE7B7' : '#F1F5F9'} stroke="#0F172A" strokeWidth="1.5" />
            ))}
            <text x="150" y="102" fontSize="11" fontWeight="bold" fill="#065F46" textAnchor="middle">۱/۲ = ۲/۴ = ۴/۸ (همگی مساوی نصف شکل!)</text>
          </svg>
        </div>
      );

    case 'frc_l4':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center">
          <svg width="310" height="84" viewBox="0 0 310 84" className="max-w-full h-auto" aria-label="جمع کسرهای هم‌مخرج دو‌پنجم بعلاوه یک‌پنجم مساوی سه‌پنجم">
            {[0, 1, 2, 3, 4].map((i) => (
              <rect
                key={i}
                x={25 + i * 52}
                y={14}
                width={48}
                height={34}
                rx="6"
                fill={i < 2 ? '#3B82F6' : i === 2 ? '#F59E0B' : '#F1F5F9'}
                stroke="#1E293B"
                strokeWidth="2"
              />
            ))}
            <text x="155" y="70" fontSize="13" fontWeight="bold" fill="#1E3A8A" textAnchor="middle">۲/۵ (آبی) + ۱/۵ (نارنجی) = ۳/۵</text>
          </svg>
        </div>
      );

    case 'sta_l3':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center">
          <svg width="320" height="98" viewBox="0 0 320 98" className="max-w-full h-auto" aria-label="نمودار تصویری با کلید هر ستاره مساوی ۵ نفر">
            <rect x="10" y="8" width="300" height="58" rx="10" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.5" />
            <text x="295" y="30" fontSize="11" fontWeight="bold" fill="#334155" textAnchor="end">فوتبال</text>
            <text x="220" y="32" fontSize="15" textAnchor="end">⭐⭐⭐</text>
            <text x="95" y="30" fontSize="11" fontWeight="bold" fill="#0369A1" textAnchor="start">= ۱۵ نفر</text>

            <text x="295" y="54" fontSize="11" fontWeight="bold" fill="#334155" textAnchor="end">شنا</text>
            <text x="220" y="56" fontSize="15" textAnchor="end">⭐⭐</text>
            <text x="95" y="54" fontSize="11" fontWeight="bold" fill="#0369A1" textAnchor="start">= ۱۰ نفر</text>

            <rect x="55" y="72" width="210" height="20" rx="6" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1.5" />
            <text x="160" y="86" fontSize="10.5" fontWeight="bold" fill="#92400E" textAnchor="middle">کلید نمودار: هر ⭐ = ۵ دانش‌آموز</text>
          </svg>
        </div>
      );

    case 'amul_l3':
      return (
        <div className="bg-white rounded-2xl p-3 border border-amber-200 flex justify-center" dir="ltr">
          <svg width="240" height="114" viewBox="0 0 240 114" aria-label="ضرب تکنیکی ستونی ۳۶ در ۴ برابر با ۱۴۴">
            <text x="106" y="20" fontSize="12" fontWeight="bold" fill="#DC2626" textAnchor="middle">۲</text>
            <text x="106" y="44" fontSize="20" fontWeight="bold" fill="#1E293B" textAnchor="middle">۳</text>
            <text x="148" y="44" fontSize="20" fontWeight="bold" fill="#1E293B" textAnchor="middle">۶</text>
            <text x="70" y="72" fontSize="18" fontWeight="bold" fill="#2563EB" textAnchor="middle">×</text>
            <text x="148" y="72" fontSize="20" fontWeight="bold" fill="#1E293B" textAnchor="middle">۴</text>
            <line x1="46" y1="82" x2="174" y2="82" stroke="#334155" strokeWidth="2.5" />
            <text x="64" y="106" fontSize="20" fontWeight="bold" fill="#059669" textAnchor="middle">۱</text>
            <text x="106" y="106" fontSize="20" fontWeight="bold" fill="#059669" textAnchor="middle">۴</text>
            <text x="148" y="106" fontSize="20" fontWeight="bold" fill="#059669" textAnchor="middle">۴</text>
          </svg>
        </div>
      );

    default:
      return null;
  }
};
