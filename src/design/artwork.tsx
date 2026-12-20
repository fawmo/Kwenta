import type { PackArtId } from '../domain/types';

export interface ArtProps {
  className?: string;
}

export function TallyMark({ className }: ArtProps) {
  return (
    <svg
      aria-hidden="true"
      className={className ? `kw-tally ${className}` : 'kw-tally'}
      viewBox="0 0 44 44"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect x="0" y="0" width="44" height="44" rx="13" fill="currentColor" />
      <g fill="none" strokeLinecap="round" strokeWidth="3.65">
        <path
          stroke="var(--tallies, #FAF8F5)"
          d="M10.9 14v18.1M18.3 11.7v19.8M25.7 11.5v20.1M33.1 12v17.7"
        />
        <path
          stroke="var(--slash, #D9481E)"
          strokeWidth="4.4"
          d="M6.8 29.9 37.1 13.2"
        />
      </g>
    </svg>
  );
}

export function Wordmark({ className }: ArtProps) {
  return (
    <svg
      aria-hidden="true"
      className={className ? `kw-word ${className}` : 'kw-word'}
      viewBox="0 0 173 40"
      xmlns="http://www.w3.org/2000/svg"
    >
      <g fill="currentColor">
        <path d="M1 5A3 3 0 0 1 4 2h6v14.7L24.5 2H35L19.2 18.5 35.7 38H24L12.9 24.4 10 27.5V38H1Z" />
        <path d="M30.3 11.5h9.2l4.2 16.4 5.1-16.4h7.3l5 16.4 4.3-16.4h8.7l-8.5 26.6h-8.2L52.1 22l-5 16.1h-8.2Z" />
        <path
          fillRule="evenodd"
          d="M101 27.1H82.2c.8 3.3 3.2 5 6.8 5 3 0 4.9-1 6.9-3.1l4.3 4.4c-2.8 3.6-6.9 5.3-12 5.3-8.8 0-14.6-5.7-14.6-13.9 0-8 5.9-14.1 14.2-14.1 9 0 14.4 6.6 13.2 16.4Zm-18.8-5h10.6c-.3-3.2-2.3-5-5.2-5-2.8 0-4.8 1.9-5.4 5Z"
        />
        <path d="M104 11.5h8.4v3.1c2-2.5 4.8-3.9 8.1-3.9 6.1 0 9.3 3.9 9.3 10.7V38h-8.6V23c0-3.3-1.4-4.9-4.1-4.9-2.8 0-4.6 2-4.6 5.4V38H104Z" />
        <path d="M134 5.2 142.6 2v9.5h5.8v6.8h-5.8v9.8c0 2.1.9 3.1 2.7 3.1 1.1 0 2-.2 3.1-.7v6.7a13 13 0 0 1-6.2 1.4c-5.6 0-8.2-2.8-8.2-8.8V18.3h-3v-6.8h3Z" />
        <path
          fillRule="evenodd"
          d="M151 13.8c3.2-2 7-3.1 11.2-3.1 7.3 0 10.8 3.9 10.8 10.3v17h-7.8v-2.5c-1.8 2.1-4.3 3.1-7.5 3.1-5.2 0-8.4-3.1-8.4-8 0-5.5 4.1-8.5 10.9-8.5h4.6v-.8c0-2.6-1.5-3.9-4.3-3.9-2.6 0-5 .8-7.2 2.1Zm13.8 13.4h-3.3c-2.8 0-4.2.9-4.2 2.8 0 1.6 1.1 2.6 3.1 2.6 2.7 0 4.4-1.9 4.4-4Z"
        />
      </g>
    </svg>
  );
}

export function KwentaLockup({ className }: ArtProps) {
  return (
    <span className={className ? `kw-lockup ${className}` : 'kw-lockup'}>
      <span className="sr-only" translate="no">
        Kwenta
      </span>
      <TallyMark />
      <Wordmark />
    </span>
  );
}

export function StorefrontArt({ className }: ArtProps) {
  return (
    <svg
      aria-hidden="true"
      className={className ? `kw-stall ${className}` : 'kw-stall'}
      viewBox="0 0 324 222"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="kk-sky" x1=".08" y1=".1" x2=".18" y2="1">
          <stop stopColor="#69BC93" />
          <stop offset="1" stopColor="#BBDE8A" />
        </linearGradient>
        <linearGradient id="kk-apron" x1=".3" y1="0" x2="1" y2="1">
          <stop stopColor="#FFD665" />
          <stop offset="1" stopColor="#F3A429" />
        </linearGradient>
        <linearGradient id="kk-counter" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#B7613B" />
          <stop offset=".2" stopColor="#E78D49" />
          <stop offset="1" stopColor="#F7B667" />
        </linearGradient>
        <linearGradient id="kk-face" x1=".3" x2=".6" y1=".3" y2="1">
          <stop stopColor="#FFBB84" />
          <stop offset="1" stopColor="#EE9665" />
        </linearGradient>
      </defs>
      <g strokeLinecap="round" strokeLinejoin="round">
        <path
          fill="url(#kk-sky)"
          d="M40 192C17 108 88 6 192 11c79 4 123 57 123 137v63H53Z"
        />
        <path
          d="M175 14c-76-5-144 79-130 169l16 28h145Z"
          fill="#53AD86"
          opacity=".48"
        />
        <circle cx="212" cy="65" r="41" fill="#FFE29A" />
        <path
          d="M151 89c17-36 41-44 72-44 28 0 61 16 80 47l14 88-176-10Z"
          fill="#FDEDB4"
          opacity=".35"
        />
        <path
          d="M77 80q4-6 16-6c2-13 26-14 29 0q13-2 19 6Zm153-34q5-6 11-4c3-10 19-10 21 1 10-3 13 3 13 3Z"
          fill="#F2F8CC"
        />
        <g fill="none" stroke="#195941" strokeWidth="2.2">
          <path d="M127 35q6-1 9 4 1-6 8-8M150 24q5-1 7 3 1-4 6-6" />
        </g>
        <path
          d="M40 140q45-54 77-49t82 30q60-59 113-20l10 107-282 6Z"
          fill="#439675"
        />
        <path
          d="M48 163Q77 111 130 123l54 27 110-33 30 25v69H47Z"
          fill="#287C5C"
        />
        <path
          fill="#266C52"
          d="M268 153Q252 70 283 17q-42 49-24 135Z"
        />
        <g fill="#317E56">
          <path d="M278 37q-17-21-40-13l14 3-4 3 15-1-3 4Zm0 1q-7-25 9-37l-1 9 5-2-6 12 5-1Z" />
          <path d="M276 36q22-26 46-14l-13 3 6 4-19 1 4 4Z" />
          <path d="M275 36q29-6 45 19l-20-10 2 7-14-12 2 5Z" />
          <path d="M278 36q-45-1-51 30l10-10v7l10-16 2 5Z" />
        </g>
        <g fill="#95D46E">
          <path d="M277 36q-3-14-16-21 18 1 16 21m0 0q12-22 31-14-15-1-31 14Z" />
          <path d="M277 36q-24 1-29 18 12-13 29-18Z" />
        </g>
        <g fill="#147151">
          <path d="M55 171Q20 151 6 107q39 4 43 44L33 80q31 9 33 64c-5-53 22-67 22-67s1 56-21 86ZM278 188q4-83 36-99 1 27-11 52 11-19 21-20v71Z" />
        </g>
        <path d="M273 70l22 29v100h-24z" fill="#AD663B" />
        <path fill="#F6C17A" d="M73 85h207v116H73z" />
        <path fill="#8D4F30" d="M84 91h187v77H84z" />
        <path fill="#54392A" d="M88 97h179v64H88z" />
        <path fill="#634933" d="M94 97h64v62H94Zm134-1h34v63h-34Z" />
        <path
          d="M95 103h5v54h-5zm33 0h5v54h-5zm-40 27h65v5H88zm139-6h40v5h-40z"
          fill="#BA7041"
        />
        <path
          d="M88 130h63m77-6h38"
          strokeWidth="2.2"
          stroke="#EEAF65"
          fill="none"
        />
        <g fill="#F36D41">
          <path d="M101 103h11l-1 4 1 18h-11l1-7Z" />
          <path d="M245 97h8v23h-8z" />
        </g>
        <g fill="#F6CA52">
          <path d="M114 105h11v20h-11ZM91 140h7v16h-7Zm46-38h9v22h-9Zm117 1h9v17h-9z" />
        </g>
        <g fill="#7BC6AD">
          <path d="M88 101h10v22H88zm145 0h9v19h-9Zm-116 40h9v15h-9Z" />
        </g>
        <g stroke="#FFF4CB" strokeWidth="2.4">
          <path d="M91 110h4m9 3h5m8 1h5m17-1h4m93-2h3m8-2h4m5 2h4" />
        </g>
        <path
          fill="#122D29"
          d="M147 140q-9-7-3-23c-4-15 3-29 15-34 1-15 12-19 24-13q8-8 23 0c26 10 31 55 11 69l-45 12Z"
        />
        <path
          fill="#293933"
          d="M144 113c3-31 34-47 55-36-20 4-33 16-44 31Z"
        />
        <path
          d="M145 133q-10-4-17-13l-8-13-9 8c5 19 16 34 33 36Z"
          fill="#F7A775"
        />
        <path
          d="M114 119c-6-3-8-6-9-13l-1-6q0-4 3-3l4 7-2-10q0-4 3-3l4 10v-9c0-3 4-3 4 1l1 10 2-6c2-4 5-1 4 2l-1 9c-2 6-6 9-12 11Z"
          fill="#FFB784"
        />
        <path
          d="M125 129q5 10 14 9l-4 8c-5-3-9-10-10-17Z"
          fill="#DC7655"
        />
        <path
          d="M126 136q7-4 9-13l17 6 17-4h36q20 4 25 30l-11 6h-78l2-13q-9-3-17-12Z"
          fill="#52B19A"
        />
        <path
          d="M149 138q-2 9-6 10l-1 14h84l-5-17-17 2-26-3Z"
          fill="#23826E"
        />
        <path fill="#E78D5E" d="M175 116h22v17q-11 10-22-1Z" />
        <path
          d="M160 126l8-2 4 19 26-1 6-18 7 4-4 30h-43Z"
          fill="url(#kk-apron)"
        />
        <g fill="#F8AA79">
          <ellipse cx="156" cy="110" rx="6" ry="7.5" />
          <ellipse cx="216" cy="108" rx="6" ry="7.5" />
        </g>
        <path
          d="M155 101c2-17 21-25 39-23 15 1 22 10 22 24s-6 29-30 29c-20 0-32-13-31-30Z"
          fill="url(#kk-face)"
        />
        <path
          d="M151 106c0-19 7-36 37-34 27 0 37 17 31 33l-5 1-2-11q-11-2-16-13-7 14-34 16l-4 11Z"
          fill="#192D2B"
        />
        <path
          d="M163 91q11-12 25-13"
          stroke="#36504A"
          strokeWidth="3"
          fill="none"
        />
        <g fill="none" stroke="#432D29" strokeWidth="2.6">
          <path d="M167 109q3-6 8 0m20-1q4-6 8 0" />
          <path d="m167 102 6-1m22-1 6 1" strokeWidth="1.8" />
        </g>
        <g fill="#EB7854" opacity=".86">
          <ellipse cx="166" cy="115" rx="5.3" ry="3.1" />
          <ellipse cx="205" cy="114" rx="5.3" ry="3.1" />
        </g>
        <path
          d="M179 116q6 3 13-1c-1 11-12 9-13 1Z"
          fill="#8F412F"
        />
        <path
          d="M181 117.4q4 1 9-.7"
          fill="none"
          stroke="#FFF5DC"
          strokeWidth="1.6"
        />
        <path
          d="M218 151q-7-2-20-1l-14 1q-5 2-5 6h43q9 0 7-8Z"
          fill="#FFB682"
        />
        <g>
          <path d="M66 160h221v45H66Z" fill="url(#kk-counter)" />
          <path
            d="M76 166v35m13-35v35m13-35v35m13-35v35m13-35v35m13-35v35m13-35v35m13-35v35m13-35v35m13-35v35m13-35v35m13-35v35m13-35v35m13-35v35m13-35v35m13-35v35"
            fill="none"
            stroke="#CD7040"
            strokeWidth="1.4"
          />
          <path d="M64 156h225l-2 10H65Z" fill="#AE5135" />
          <rect x="61" y="154" width="231" height="8" rx="3" fill="#FFE3A4" />
          <rect x="62" y="201" width="231" height="6" rx="2" fill="#974B31" />
        </g>
        <path
          fill="#0A5B49"
          stroke="#FFDB93"
          strokeWidth="2"
          d="M144 170h68q5 0 5 4v16q0 4-5 4h-68q-4 0-4-4v-16q0-4 4-4Z"
        />
        <g transform="translate(149 175) scale(0.341 0.35)" fill="#FFF7D8">
          <path d="M1 5A3 3 0 0 1 4 2h6v14.7L24.5 2H35L19.2 18.5 35.7 38H24L12.9 24.4 10 27.5V38H1Z" />
          <path d="M30.3 11.5h9.2l4.2 16.4 5.1-16.4h7.3l5 16.4 4.3-16.4h8.7l-8.5 26.6h-8.2L52.1 22l-5 16.1h-8.2Z" />
          <path
            fillRule="evenodd"
            d="M101 27.1H82.2c.8 3.3 3.2 5 6.8 5 3 0 4.9-1 6.9-3.1l4.3 4.4c-2.8 3.6-6.9 5.3-12 5.3-8.8 0-14.6-5.7-14.6-13.9 0-8 5.9-14.1 14.2-14.1 9 0 14.4 6.6 13.2 16.4Zm-18.8-5h10.6c-.3-3.2-2.3-5-5.2-5-2.8 0-4.8 1.9-5.4 5Z"
          />
          <path d="M104 11.5h8.4v3.1c2-2.5 4.8-3.9 8.1-3.9 6.1 0 9.3 3.9 9.3 10.7V38h-8.6V23c0-3.3-1.4-4.9-4.1-4.9-2.8 0-4.6 2-4.6 5.4V38H104Z" />
          <path d="M134 5.2 142.6 2v9.5h5.8v6.8h-5.8v9.8c0 2.1.9 3.1 2.7 3.1 1.1 0 2-.2 3.1-.7v6.7a13 13 0 0 1-6.2 1.4c-5.6 0-8.2-2.8-8.2-8.8V18.3h-3v-6.8h3Z" />
          <path
            fillRule="evenodd"
            d="M151 13.8c3.2-2 7-3.1 11.2-3.1 7.3 0 10.8 3.9 10.8 10.3v17h-7.8v-2.5c-1.8 2.1-4.3 3.1-7.5 3.1-5.2 0-8.4-3.1-8.4-8 0-5.5 4.1-8.5 10.9-8.5h4.6v-.8c0-2.6-1.5-3.9-4.3-3.9-2.6 0-5 .8-7.2 2.1Zm13.8 13.4h-3.3c-2.8 0-4.2.9-4.2 2.8 0 1.6 1.1 2.6 3.1 2.6 2.7 0 4.4-1.9 4.4-4Z"
          />
        </g>
        <g>
          <rect x="81" y="130" width="24" height="25" rx="5" fill="#B6E5D6" />
          <rect x="83" y="127" width="20" height="5" rx="2" fill="#EF7943" />
          <rect x="84" y="136" width="18" height="16" rx="2" fill="#FFC745" />
          <path d="M85 134v14" stroke="#FFF5CA" strokeWidth="2" />
          <rect x="107" y="136" width="24" height="19" rx="4" fill="#B6E5D6" />
          <rect x="109" y="133" width="20" height="4" rx="1" fill="#FFE7AD" />
          <g fill="#F16B49">
            <circle cx="114" cy="149" r="3.5" />
            <circle cx="121" cy="149" r="3.6" />
            <circle cx="125" cy="145" r="3.4" />
            <circle cx="117" cy="143" r="3.6" />
          </g>
          <path d="M111 139v9" stroke="#FFF5CA" strokeWidth="2" />
        </g>
        <g fill="#FFCC4D" stroke="#DFA132" strokeWidth="1.5">
          <path d="M240 146q15 3 18-19 7 9 1 16t-19 3Z" />
          <path d="M229 145q16 7 24-14 4 9-3 16t-21-2Z" />
          <path d="M239 151q16-2 17-20 10 18-8 22Z" />
        </g>
        <path d="M226 144h44l-4 11h-34Z" fill="#DE7840" />
        <path d="M73 58h210l13 34H64Z" fill="#783E2A" opacity=".55" />
        <path d="M72 41q0-5 6-5h200q5 0 6 5v8H72Z" fill="#E9853F" />
        <path d="M78 38h197" strokeWidth="3.6" stroke="#FFE49D" />
        <path d="M74 43h208l22 31H50Z" fill="#FFF3CF" />
        <path
          d="M74 43h23L79 74H50Zm46 0h23l-8 31h-28Zm46 0h23l2 31h-28Zm46 0h23l12 31h-28Zm46 0h24l22 31h-28Z"
          fill="#FFC443"
        />
        <path
          d="M50 74h29v5c0 18-29 18-29 0Zm57 0h28v5c0 18-28 18-28 0Zm56 0h28v5c0 18-28 18-28 0Zm56 0h28v5c0 18-28 18-28 0Zm57 0h28v5c0 18-28 18-28 0Z"
          fill="#F79A32"
        />
        <path
          d="M79 74h28v5c0 18-28 18-28 0Zm56 0h28v5c0 18-28 18-28 0Zm56 0h28v5c0 18-28 18-28 0Zm56 0h29v5c0 18-29 18-29 0Z"
          fill="#FFE5AA"
        />
        <path d="M51 74h252" stroke="#FFF1C3" strokeWidth="1.5" />
        <path
          d="M29 206q8-11 30-11l219-2q32 0 45 15H27Z"
          fill="#195744"
          opacity=".28"
        />
        <path
          d="M54 177c-22-1-36-21-35-35q23 5 35 35Z"
          fill="#54B67A"
        />
        <path
          d="M55 176c-20-18-14-47-8-52q16 12 8 52Z"
          fill="#A1D675"
        />
        <path
          d="M56 177q1-30 23-40c4 17-9 33-23 40Z"
          fill="#62B878"
        />
        <path
          d="m55 177-7-40m9 39 16-26m-19 27-25-24"
          stroke="#277456"
          strokeWidth="1.6"
          fill="none"
        />
        <path d="M35 174h39l-5 31H40Z" fill="#E86E43" />
        <rect x="32" y="171" width="45" height="8" rx="2" fill="#FFAA68" />
        <path
          fill="#30895F"
          d="M286 205q-15-52 15-82 9 23-2 38l2 9q10-29 23-31v70h-53q-29-22-27-46 21 6 42 42Z"
        />
        <path
          d="M290 207q-24-34-20-62 18 6 23 40l2 20q4-27 29-34v37Z"
          fill="#5DB472"
        />
        <path
          d="M290 207q-20-18-34-15 10 15 34 17m14 0q8-18 20-16v15Z"
          fill="#A3D873"
        />
        <path d="M29 207h295" stroke="#0D4639" strokeWidth="3.5" />
        <path
          d="M32 74 20 70m21-9-9-13m26 2-2-13"
          stroke="#FFD662"
          strokeWidth="4.2"
          fill="none"
        />
      </g>
    </svg>
  );
}

const SAFE_PACK_DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export interface PackArtProps {
  artId: PackArtId;
  imageDataUrl?: string;
  alt?: string;
  className?: string;
}

export function PackArt({ artId, imageDataUrl, alt, className }: PackArtProps) {
  if (typeof imageDataUrl === 'string' && SAFE_PACK_DATA_URL_RE.test(imageDataUrl)) {
    return (
      <img
        src={imageDataUrl}
        alt={alt ?? ''}
        className={className ? `kw-pack-photo ${className}` : 'kw-pack-photo'}
        loading="lazy"
      />
    );
  }

  const cls = className ? `kw-pack-art ${className}` : 'kw-pack-art';

  if (artId === 'banana') {
    return (
      <svg aria-hidden="true" className={cls} viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <rect x="1" y="1" width="62" height="62" rx="17" className="kw-pack-bg-banana" />
        <ellipse cx="33" cy="55" rx="18" ry="3" fill="#F2CE82" />
        <g transform="rotate(-9 32 32)">
          <path
            d="M15 9h34l-1 7q3.5 16 0 32l1 7H15l1-7q-3.5-16 0-32Z"
            fill="#FFCA3C"
            stroke="#DA8F1B"
            strokeWidth="1.4"
          />
          <path d="M16 42q16 5 33-8l-1 13H16Z" fill="#FA9921" />
          <path d="M15 15h34M15 49h34" fill="none" stroke="#D9820F" strokeWidth="1.5" />
          <path
            d="M20 12h23M20 52h22"
            stroke="#FFEDB3"
            strokeWidth="1.3"
            strokeDasharray="1.5 1.5"
          />
          <path
            d="M18 17q-2 13 0 20"
            fill="none"
            stroke="#FFE699"
            strokeWidth="2.7"
            strokeLinecap="round"
          />
          <circle cx="32" cy="31" r="13.8" fill="#155841" stroke="#FFECB0" strokeWidth="1.5" />
          <path d="M22 32q12 4 16-7 6 5-2 12-9 5-14-5Z" fill="#FFDB5C" />
          <path d="M22 32q10 7 17-3" fill="none" stroke="#FCA135" strokeWidth="1.3" />
          <path
            d="m37 26 2-4m-3 5q-6-1-8-6 7-1 8 6Z"
            stroke="#ACDF94"
            strokeWidth="1.3"
            fill="#C9EAA2"
            strokeLinecap="round"
          />
        </g>
      </svg>
    );
  }

  if (artId === 'crisps') {
    return (
      <svg aria-hidden="true" className={cls} viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <rect x="1" y="1" width="62" height="62" rx="17" className="kw-pack-bg-crisps" />
        <ellipse cx="32" cy="55" rx="19" ry="3" fill="#EBC1A9" />
        <g transform="rotate(8 32 32)">
          <path
            d="M14 10h36l-2 7q5 15 0 31l2 6H14l2-6q-5-16 0-31Z"
            fill="#F76A47"
            stroke="#BD452F"
            strokeWidth="1.4"
          />
          <path d="M15 16h34M15 48h34" stroke="#B64327" strokeWidth="1.6" />
          <path
            d="M18 13h28M18 51h28"
            fill="none"
            stroke="#FFCE8F"
            strokeWidth="1.5"
            strokeDasharray="1.5 1.5"
          />
          <path d="M14 34q11-17 35-15l1 15q-10 17-35 10Z" fill="#C3412A" />
          <ellipse cx="32" cy="32" rx="15.5" ry="12.5" fill="#FFF2D1" />
          <g stroke="#D5822A" fill="#FFCB6A" strokeWidth="1.4">
            <path d="M25 23q6-3 9 3t-3 7q-3 .4-2-3t-3-1q-5 1-3-3Z" />
            <path d="M38 26q7 1 4 8t-7 3q-2-2 2-4t-1-3q-2-3 2-4Z" />
            <path d="M22 32q2-3 5 0t5 3q4 4-2 5-10 0-8-8Z" />
          </g>
          <path
            d="M24 25q4-3 7 1m-7 8q2 4 6 3m10-8q1 3-2 5"
            fill="none"
            stroke="#FFF4C3"
            strokeLinecap="round"
            strokeWidth="1.4"
          />
        </g>
      </svg>
    );
  }

  if (artId === 'sweets') {
    return (
      <svg aria-hidden="true" className={cls} viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <rect x="1" y="1" width="62" height="62" rx="17" className="kw-pack-bg-sweets" />
        <ellipse cx="32" cy="52.5" rx="20" ry="3.5" fill="#D5C4EE" />
        <g transform="rotate(-12 32 32)" strokeLinejoin="round">
          <g fill="#AA82D8" stroke="#795198" strokeWidth="1.3">
            <path d="m18 24-9-6-2 5 3 4-3 6 10-1M46 25l10-7 2 6-2 3 1 6-12-1" />
            <rect x="16" y="16" width="32" height="20" rx="8" />
          </g>
          <rect x="21" y="19" width="22" height="14" rx="6" fill="#FAEDCA" />
          <path d="M24 24q9-6 15 0" fill="none" stroke="#FFFDF2" strokeWidth="2" />
        </g>
        <g transform="rotate(8 32 41)" strokeLinejoin="round">
          <path
            d="M19 36 8 31l1 6-2 4 1 6 12-2M45 37l11-5-1 5 2 4-2 8-11-5"
            fill="#A27BD0"
            stroke="#724692"
            strokeWidth="1.3"
          />
          <rect
            x="16"
            y="29"
            width="32"
            height="22"
            rx="8"
            fill="#9063BF"
            stroke="#704294"
            strokeWidth="1.4"
          />
          <rect
            x="21"
            y="32"
            width="22"
            height="16"
            rx="6.5"
            fill="#FFE3A5"
            stroke="#FFF8DD"
            strokeWidth="1"
          />
          <path
            d="M24 37q7-5 15-1"
            fill="none"
            stroke="#FFFBDB"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M31 40h2m-7 3h2m8-1h2"
            stroke="#D2954C"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </g>
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" className={cls} viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
      <rect x="1" y="1" width="62" height="62" rx="17" className="kw-pack-bg-pack" />
      <g stroke="#235F45" strokeWidth="1.5" strokeLinejoin="round">
        <path d="M14 24 32 14l18 10v20L32 54 14 44Z" fill="#91CD92" />
        <path d="M14 24 32 14l18 10-18 9Z" fill="#C0E49F" />
        <path d="m32 33 18-9v20L32 54Z" fill="#67A77A" />
        <path d="m21 20 5-3 17 10v9l-5 2v-8Z" fill="#FFDA77" />
      </g>
    </svg>
  );
}

export function BackupFolderArt({ className }: ArtProps) {
  return (
    <svg
      aria-hidden="true"
      className={className ? `kw-backup-art ${className}` : 'kw-backup-art'}
      viewBox="0 0 136 95"
      xmlns="http://www.w3.org/2000/svg"
    >
      <ellipse cx="67" cy="86" rx="53" ry="6" fill="var(--leaf)" opacity=".12" />
      <path
        d="M20 74 15 26q0-6 6-6h27l10 9h51q5 0 5 6l-4 39Z"
        fill="var(--pine)"
      />
      <g transform="rotate(8 74 40)">
        <rect x="48" y="5" width="49" height="64" rx="6" fill="var(--on-hero)" />
        <g transform="translate(54 11) scale(0.4318)">
          <rect x="0" y="0" width="44" height="44" rx="13" fill="var(--pine)" />
          <g fill="none" strokeLinecap="round" strokeWidth="3.65">
            <path
              stroke="var(--tallies, #FAF8F5)"
              d="M10.9 14v18.1M18.3 11.7v19.8M25.7 11.5v20.1M33.1 12v17.7"
            />
            <path stroke="var(--slash, #D9481E)" strokeWidth="4.4" d="M6.8 29.9 37.1 13.2" />
          </g>
        </g>
        <path
          d="M56 36h32m-32 6h21"
          stroke="var(--pine)"
          strokeWidth="3"
          opacity=".3"
          strokeLinecap="round"
        />
      </g>
      <path
        d="M20 78 13 43q0-5 6-5h29l10 8h59q6 0 4 7l-6 25q-1 6-8 6H28q-7 0-8-6Z"
        fill="var(--mango)"
      />
      <path
        d="M23 56h29"
        stroke="var(--on-hero)"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <circle
        cx="103"
        cy="68"
        r="19"
        fill="var(--deep)"
        stroke="var(--mint)"
        strokeWidth="4"
      />
      <path
        d="M9 8v9M4.5 12.5h9M118 14v13m-6.5-6.5h13"
        fill="none"
        stroke="var(--leaf)"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="m95 67 6 6 10-11"
        fill="none"
        stroke="var(--on-hero)"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
