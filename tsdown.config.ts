import {defineConfig} from 'tsdown'

export default defineConfig({
  entry: './src/mod.ts',
  unbundle: true,
  dts: {
    generator: 'tsgo',
  },
})
