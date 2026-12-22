const palette = ['#be185d', '#db2777', '#f472b6', '#9d174d']
const light = ['#ffffff', '#fce7f3', '#fbcfe8', '#ffffff']

export default function ThreeDot({ label = 'در حال بارگذاری', inverse = false, color = inverse ? light : palette }) {
  return <span role="status" className="inline-flex items-center justify-center gap-1.5 align-middle"
    style={{ '--dot-start': color[0], '--dot-end': color[3] }}>
    <span className="sr-only">{label}</span>
    {color.slice(0, 3).map((tone, index) => <span key={index} aria-hidden="true"
      className="loading-dot size-2 rounded-full" style={{ backgroundColor: tone, animationDelay: index * 140 + 'ms' }}/>)}
  </span>
}
