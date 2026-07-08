import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["@huggingface/transformers"],
  outputFileTracingIncludes: {
    "/api/analyze": ["./node_modules/onnxruntime-node/bin/**/*"]
  }
};

export default nextConfig;
