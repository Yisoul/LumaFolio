import type { TemplateDefinition } from './types'

const image = (x: number, y: number, width: number, height: number, zIndex: number, radius = 0): TemplateDefinition['layers'][number] => ({
  type: 'image',
  x,
  y,
  width,
  height,
  rotation: 0,
  zIndex,
  style: { fit: 'cover', radius }
})

const title = (x: number, y: number, width: number, text = '{{album}}', fontSize = 64, height = 0.12): TemplateDefinition['layers'][number] => ({
  type: 'text',
  x,
  y,
  width,
  height,
  rotation: 0,
  zIndex: 20,
  text,
  style: {
    fontSize,
    color: '#ffffff',
    fontFamily: 'Microsoft YaHei',
    fontWeight: 'bold',
    align: 'left',
    letterSpacing: 0,
    lineHeight: 1.2
  }
})

export const BUILT_IN_TEMPLATES: TemplateDefinition[] = [
  {
    id: 'single',
    name: '单图全幅',
    category: 'pages',
    canvasWidth: 1080,
    canvasHeight: 1440,
    background: '#ffffff',
    layers: [image(0, 0, 1, 1, 1)]
  },
  {
    id: 'two-horizontal',
    name: '两张横排',
    category: 'pages',
    canvasWidth: 1080,
    canvasHeight: 1440,
    background: '#f4f1ea',
    layers: [image(0.03, 0.04, 0.455, 0.92, 1), image(0.515, 0.04, 0.455, 0.92, 2)]
  },
  {
    id: 'two-vertical',
    name: '两张竖排',
    category: 'pages',
    canvasWidth: 1080,
    canvasHeight: 1440,
    background: '#f4f1ea',
    layers: [image(0.05, 0.035, 0.9, 0.44, 1), image(0.05, 0.525, 0.9, 0.44, 2)]
  },
  {
    id: 'hero-two',
    name: '主图加两副图',
    category: 'pages',
    canvasWidth: 1080,
    canvasHeight: 1440,
    background: '#f4f1ea',
    layers: [image(0.05, 0.04, 0.9, 0.58, 1), image(0.05, 0.65, 0.435, 0.31, 2), image(0.515, 0.65, 0.435, 0.31, 3)]
  },
  {
    id: 'grid-four',
    name: '四宫格',
    category: 'pages',
    canvasWidth: 1080,
    canvasHeight: 1440,
    background: '#f4f1ea',
    layers: [
      image(0.04, 0.04, 0.445, 0.445, 1), image(0.515, 0.04, 0.445, 0.445, 2),
      image(0.04, 0.515, 0.445, 0.445, 3), image(0.515, 0.515, 0.445, 0.445, 4)
    ]
  },
  {
    id: 'grid-six',
    name: '六宫格',
    category: 'pages',
    canvasWidth: 1080,
    canvasHeight: 1440,
    background: '#f4f1ea',
    layers: [
      image(0.04, 0.04, 0.445, 0.29, 1), image(0.515, 0.04, 0.445, 0.29, 2),
      image(0.04, 0.355, 0.445, 0.29, 3), image(0.515, 0.355, 0.445, 0.29, 4),
      image(0.04, 0.67, 0.445, 0.29, 5), image(0.515, 0.67, 0.445, 0.29, 6)
    ]
  },
  {
    id: 'cover-title',
    name: '封面加标题',
    category: 'pages',
    canvasWidth: 1080,
    canvasHeight: 1440,
    background: '#111111',
    layers: [image(0, 0, 1, 1, 1), title(0.07, 0.79, 0.86)]
  },
  {
    id: 'strip-four',
    name: '四图长条',
    category: 'long_image',
    canvasWidth: 1080,
    canvasHeight: 4320,
    background: '#f4f1ea',
    layers: [
      image(0.04, 0.012, 0.92, 0.235, 1), image(0.04, 0.257, 0.92, 0.235, 2),
      image(0.04, 0.502, 0.92, 0.235, 3), image(0.04, 0.747, 0.92, 0.235, 4)
    ]
  },
  {
    id: 'three-horizontal',
    name: '三图并排',
    category: 'pages',
    canvasWidth: 1080,
    canvasHeight: 1440,
    background: '#f4f1ea',
    layers: [image(0.035, 0.035, 0.2967, 0.93, 1), image(0.3517, 0.035, 0.2967, 0.93, 2), image(0.6683, 0.035, 0.2967, 0.93, 3)]
  },
  {
    id: 'three-vertical',
    name: '三图竖排',
    category: 'pages',
    canvasWidth: 1080,
    canvasHeight: 1440,
    background: '#f4f1ea',
    layers: [image(0.04, 0.035, 0.92, 0.295, 1), image(0.04, 0.352, 0.92, 0.295, 2), image(0.04, 0.67, 0.92, 0.295, 3)]
  },
  {
    id: 'hero-three',
    name: '主图加三副图',
    category: 'pages',
    canvasWidth: 1080,
    canvasHeight: 1440,
    background: '#f4f1ea',
    layers: [image(0.05, 0.04, 0.9, 0.56, 1), image(0.05, 0.63, 0.2867, 0.33, 2), image(0.3567, 0.63, 0.2867, 0.33, 3), image(0.6633, 0.63, 0.2867, 0.33, 4)]
  },
  {
    id: 'mosaic-four',
    name: '四图错落',
    category: 'pages',
    canvasWidth: 1080,
    canvasHeight: 1440,
    background: '#f4f1ea',
    layers: [image(0.04, 0.04, 0.55, 0.92, 1), image(0.61, 0.04, 0.35, 0.2933, 2), image(0.61, 0.3533, 0.35, 0.2933, 3), image(0.61, 0.6667, 0.35, 0.2933, 4)]
  },
  {
    id: 'grid-five',
    name: '五宫格',
    category: 'pages',
    canvasWidth: 1080,
    canvasHeight: 1440,
    background: '#f4f1ea',
    layers: [image(0.04, 0.04, 0.45, 0.44, 1), image(0.51, 0.04, 0.45, 0.44, 2), image(0.04, 0.52, 0.2933, 0.44, 3), image(0.3533, 0.52, 0.2933, 0.44, 4), image(0.6667, 0.52, 0.2933, 0.44, 5)]
  },
  {
    id: 'grid-nine',
    name: '九宫格',
    category: 'pages',
    canvasWidth: 1080,
    canvasHeight: 1440,
    background: '#f4f1ea',
    layers: [
      image(0.04, 0.04, 0.2933, 0.2933, 1), image(0.3533, 0.04, 0.2933, 0.2933, 2), image(0.6667, 0.04, 0.2933, 0.2933, 3),
      image(0.04, 0.3533, 0.2933, 0.2933, 4), image(0.3533, 0.3533, 0.2933, 0.2933, 5), image(0.6667, 0.3533, 0.2933, 0.2933, 6),
      image(0.04, 0.6667, 0.2933, 0.2933, 7), image(0.3533, 0.6667, 0.2933, 0.2933, 8), image(0.6667, 0.6667, 0.2933, 0.2933, 9)
    ]
  },
  {
    id: 'card-four',
    name: '四图卡片',
    category: 'pages',
    canvasWidth: 1080,
    canvasHeight: 1440,
    background: '#ffffff',
    layers: [image(0.07, 0.07, 0.4, 0.4, 1, 12), image(0.53, 0.07, 0.4, 0.4, 2, 12), image(0.07, 0.53, 0.4, 0.4, 3, 12), image(0.53, 0.53, 0.4, 0.4, 4, 12)]
  },
  {
    id: 'filmstrip-four',
    name: '胶片四格',
    category: 'pages',
    canvasWidth: 1080,
    canvasHeight: 1440,
    background: '#141416',
    layers: [image(0.05, 0.025, 0.9, 0.225, 1, 8), image(0.05, 0.27, 0.9, 0.225, 2, 8), image(0.05, 0.515, 0.9, 0.225, 3, 8), image(0.05, 0.76, 0.9, 0.225, 4, 8)]
  },
  {
    id: 'long-strip-3',
    name: '三图长竖条',
    category: 'long_image',
    canvasWidth: 1080,
    canvasHeight: 4320,
    background: '#141416',
    layers: [image(0, 0, 1, 0.3334, 1), image(0, 0.3333, 1, 0.3334, 2), image(0, 0.6666, 1, 0.3334, 3)]
  },
  {
    id: 'long-strip-4',
    name: '四图长竖条',
    category: 'long_image',
    canvasWidth: 1080,
    canvasHeight: 5400,
    background: '#141416',
    layers: [image(0, 0, 1, 0.25, 1), image(0, 0.25, 1, 0.25, 2), image(0, 0.5, 1, 0.25, 3), image(0, 0.75, 1, 0.25, 4)]
  },
  {
    id: 'long-strip-6',
    name: '六图长竖条',
    category: 'long_image',
    canvasWidth: 1080,
    canvasHeight: 6480,
    background: '#141416',
    layers: [image(0, 0, 1, 0.1667, 1), image(0, 0.1666, 1, 0.1667, 2), image(0, 0.3332, 1, 0.1667, 3), image(0, 0.4998, 1, 0.1667, 4), image(0, 0.6664, 1, 0.1667, 5), image(0, 0.833, 1, 0.1667, 6)]
  },
  {
    id: 'long-strip-collage',
    name: '错落长竖条',
    category: 'long_image',
    canvasWidth: 1080,
    canvasHeight: 5400,
    background: '#141416',
    layers: [
      image(0, 0, 1, 0.25, 1), image(0, 0.25, 0.5, 0.125, 2), image(0.5, 0.25, 0.5, 0.125, 3),
      image(0, 0.375, 1, 0.25, 4), image(0, 0.625, 0.5, 0.125, 5), image(0.5, 0.625, 0.5, 0.125, 6),
      image(0, 0.75, 1, 0.25, 7)
    ]
  },
  {
    id: 'long-strip-title',
    name: '带标题长竖条',
    category: 'long_image',
    canvasWidth: 1080,
    canvasHeight: 4800,
    background: '#111111',
    layers: [
      title(0.06, 0.012, 0.88, '{{album}}', 56, 0.06),
      image(0, 0.085, 1, 0.3, 1), image(0, 0.385, 1, 0.3, 2), image(0, 0.685, 1, 0.3, 3)
    ]
  }
]
