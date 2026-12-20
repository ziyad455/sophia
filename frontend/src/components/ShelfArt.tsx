import { memo } from 'react'

export function SophiaMark() {
  return (
    <svg
      viewBox="0 0 48 44"
      width="42"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M24 38C18 31 12 30 2 30V12l5 1M24 38c6-7 12-8 22-8V12l-5 1" />
      <path d="M24 36Q18 26 7 25V8Q18 9 24 21Q30 9 41 8V25Q30 26 24 36V21" />
      <path d="M24 1q1 7 6 7-5 1-6 7-1-6-6-7 5 0 6-7" fill="currentColor" stroke="none" />
    </svg>
  )
}

// Ink, paper and foil follow the mood. This artwork never overlays a PDF.
export const ShelfArt = memo(function ShelfArt({ book = false }: { book?: boolean }) {
  const ink = 'var(--land)'
  const gold = 'var(--foil)'
  const paper = 'var(--sky)'
  return (
    <svg
      aria-hidden="true"
      className="shelf-art"
      viewBox="0 0 540 300"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <defs>
        <linearGradient id="haze" x2="0" y2="1">
          <stop stopColor={gold} stopOpacity=".03" />
          <stop offset="1" stopColor={gold} stopOpacity=".34" />
        </linearGradient>
        <path
          id="fir"
          d="M0 0l-5 17 3-1-8 15 5-2-9 14 7-2-11 18 9-4-14 20 11-4-15 21 24-7v15h6V85l23 7-14-21 10 4L9 55l9 4L7 41l7 2-9-14 5 2-8-15 3 1Z"
        />
        <path id="gleam" d="M0-8Q1-1 6 0Q1 1 0 8Q-1 1-6 0Q-1-1 0-8" />
      </defs>
      <circle cx="270" cy="158" r="135" fill="url(#haze)" stroke={gold} strokeWidth=".8" opacity=".75" />
      <circle cx="270" cy="158" r="127" stroke={gold} strokeDasharray="1 5" opacity=".55" />
      <g fill={gold}>
        {[
          [112, 84, 1],
          [76, 128, 0.65],
          [174, 36, 0.6],
          [389, 41, 0.85],
          [440, 98, 1.15],
          [315, 65, 0.65],
          [201, 87, 0.72],
          [127, 48, 0.38],
          [471, 132, 0.5],
          [270, 23, 1],
        ].map(([x, y, k]) => (
          <use key={x} href="#gleam" transform={`translate(${x} ${y}) scale(${k})`} />
        ))}
        {Array.from({ length: 36 }, (_, i) => (
          <circle key={i} cx={95 + ((i * 97) % 360)} cy={28 + ((i * 43) % 100)} r={i % 3 === 0 ? 1.2 : 0.6} />
        ))}
        <circle cx="270" cy="125" r="39" />
      </g>
      <g stroke={gold} opacity=".68">
        {Array.from({ length: 41 }, (_, i) => (
          <path
            key={i}
            d={`M270 79v-${i % 4 === 0 ? 32 : i % 2 === 0 ? 22 : 13}`}
            transform={`rotate(${i * 5 - 100} 270 125)`}
          />
        ))}
        <path d="M103 119h94m-47-6h66m-35-6h17m112 14h115m-100-6h60m-22-6h42M89 137h103m135-4h79" />
      </g>
      <path d="M95 185l67-45 18 5 33-23 58 36 43-27 16 6 37-26 82 69v30H95Z" fill={paper} />
      <path d="M95 185l67-45 18 5 33-23 58 36 43-27 16 6 37-26 82 69v30H95Z" fill={gold} opacity=".25" />
      <path d="M92 187l70-47 18 5 33-23 58 36 43-27 16 6 37-26 84 70" stroke={gold} />
      <path
        d="M213 122l-16 29 12-9-6 15 21-12 45 14Zm154-11-29 46 25-19-2 11 19-12 28 9Z"
        fill={gold}
        opacity=".45"
      />
      <path
        d="M45 207q41-20 80-58l23 17 15-6 66 24 34-8 35 10 103-44 17 11 15-9 68 70-45 27H91Z"
        fill={ink}
      />
      <path
        d="M50 204l75-55 23 17 15-6 66 24 34-8 35 10 103-44 17 11 15-9 64 65"
        stroke={gold}
        opacity=".85"
      />
      <path d="M84 192H460L340 270H200Z" fill={paper} />
      <g stroke={gold} opacity=".7">
        {Array.from({ length: 19 }, (_, i) => (
          <path key={i} d={`M${205 + ((i * 47) % 58)} ${195 + i * 3.1}h${125 - i * 5}m10 0h12m-180 0h18`} />
        ))}
      </g>
      {[0, 1].map((side) => (
        <g key={side} transform={side ? 'translate(540 0) scale(-1 1)' : undefined}>
          <path d="M29 222Q105 168 203 208L277 260 270 283Z" fill={ink} />
          <g fill={ink} stroke={gold} strokeWidth="1.1">
            {[
              [154, 151, 0.54],
              [138, 134, 0.78],
              [75, 145, 0.74],
              [95, 98, 1.1],
              [114, 158, 0.61],
              [52, 176, 0.48],
              [175, 172, 0.45],
            ].map(([x, y, k]) => (
              <use key={x} href="#fir" transform={`translate(${x} ${y + side * 6}) scale(${k})`} />
            ))}
          </g>
          <path d="M20 222h78m-34 6h55m8 0h23m-66 7h35m55-36 37 9m-93-13 35 2" stroke={gold} />
          {book && (
            <g stroke={gold}>
              <path d="M270 267Q196 232 79 254l-9-11 18-5-2-32q105-29 184 20" fill={ink} strokeWidth="3" />
              <path d="M270 258Q205 222 88 244l9-42q90-24 173 24Z" fill={paper} />
              {Array.from({ length: 6 }, (_, i) => (
                <path
                  key={i}
                  d={`M${91 + i} ${241 - i * 4}Q194 ${219 - i * 6} 270 ${255 - i * 5}`}
                  opacity=".8"
                />
              ))}
              <path d="M270 252Q203 202 110 222l-9-40q98-18 169 44Z" fill={paper} strokeWidth="1.8" />
              <path d="M270 247Q209 200 119 212l-1-42q81-11 152 56Z" fill={paper} strokeWidth="1.6" />
              {Array.from({ length: 7 }, (_, i) => (
                <path
                  key={i}
                  d={`M131 ${178 + i * 4.5}Q194 ${174 + i * 4.2} 252 ${216 + i * 3.3}`}
                  opacity=".48"
                />
              ))}
            </g>
          )}
        </g>
      ))}
      {book && <path d="M325 222q-3 33 5 56l9-11 13 4q-9-20-8-55Z" fill={gold} />}
      <g stroke={gold} opacity=".65">
        <path d="M112 264h90m-56 7h41m189-7h51m-68 8h37" />
      </g>
    </svg>
  )
})
