/// <reference types="vite/client" />

declare module "*.drawio?raw" {
  const content: string
  export default content
}
