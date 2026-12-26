// A small from-scratch C++ software renderer.
//
// No Three.js, no OpenGL, no Vulkan, no image library: this file contains
// the math, triangle rasterizer, depth buffer, procedural textures, lighting,
// particles, bloom/vignette post-processing, and a minimal PNG writer.
//
// It is intentionally a CPU renderer. That proves the lowest-level route is
// feasible and exposes exactly what a GPU API or engine normally does for us.

#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <limits>
#include <string>
#include <vector>

namespace fs = std::filesystem;

static float clampf(float v, float lo, float hi) {
  return std::max(lo, std::min(hi, v));
}
static float lerpf(float a, float b, float t) { return a + (b - a) * t; }
static float smoothstep(float edge0, float edge1, float x) {
  float t = clampf((x - edge0) / (edge1 - edge0), 0.0f, 1.0f);
  return t * t * (3.0f - 2.0f * t);
}

struct Vec2 {
  float x = 0, y = 0;
  Vec2 operator+(const Vec2& o) const { return {x + o.x, y + o.y}; }
  Vec2 operator*(float s) const { return {x * s, y * s}; }
};

struct Vec3 {
  float x = 0, y = 0, z = 0;
  Vec3 operator+(const Vec3& o) const { return {x + o.x, y + o.y, z + o.z}; }
  Vec3 operator-(const Vec3& o) const { return {x - o.x, y - o.y, z - o.z}; }
  Vec3 operator*(float s) const { return {x * s, y * s, z * s}; }
  Vec3 operator/(float s) const { return {x / s, y / s, z / s}; }
  Vec3& operator+=(const Vec3& o) { x += o.x; y += o.y; z += o.z; return *this; }
};

static float dot(const Vec3& a, const Vec3& b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}
static Vec3 cross(const Vec3& a, const Vec3& b) {
  return {a.y * b.z - a.z * b.y,
          a.z * b.x - a.x * b.z,
          a.x * b.y - a.y * b.x};
}
static float length(const Vec3& v) { return std::sqrt(dot(v, v)); }
static Vec3 normalize(const Vec3& v) {
  float len = length(v);
  return len > 1e-8f ? v / len : Vec3{0, 1, 0};
}

struct Color {
  float r = 0, g = 0, b = 0;
  Color operator+(const Color& o) const { return {r + o.r, g + o.g, b + o.b}; }
  Color operator*(float s) const { return {r * s, g * s, b * s}; }
  Color operator*(const Color& o) const { return {r * o.r, g * o.g, b * o.b}; }
  Color& operator+=(const Color& o) { r += o.r; g += o.g; b += o.b; return *this; }
};
static Color mixColor(const Color& a, const Color& b, float t) {
  return {lerpf(a.r, b.r, t), lerpf(a.g, b.g, t), lerpf(a.b, b.b, t)};
}
static float srgbToLinear(float v) {
  return v <= 0.04045f ? v / 12.92f
                       : std::pow((v + 0.055f) / 1.055f, 2.4f);
}
static Color hexColor(uint32_t hex) {
  // Authored hex values are sRGB; lighting is done in linear space.
  return {srgbToLinear(((hex >> 16) & 255) / 255.0f),
          srgbToLinear(((hex >> 8) & 255) / 255.0f),
          srgbToLinear((hex & 255) / 255.0f)};
}

struct Mat4 {
  // Row-major.
  float m[4][4]{};
  static Mat4 identity() {
    Mat4 r;
    for (int i = 0; i < 4; i++) r.m[i][i] = 1.0f;
    return r;
  }
  static Mat4 translation(float x, float y, float z) {
    Mat4 r = identity();
    r.m[0][3] = x; r.m[1][3] = y; r.m[2][3] = z;
    return r;
  }
  static Mat4 scale(float x, float y, float z) {
    Mat4 r = identity();
    r.m[0][0] = x; r.m[1][1] = y; r.m[2][2] = z;
    return r;
  }
  static Mat4 rotationX(float a) {
    Mat4 r = identity();
    float c = std::cos(a), s = std::sin(a);
    r.m[1][1] = c; r.m[1][2] = -s;
    r.m[2][1] = s; r.m[2][2] = c;
    return r;
  }
  static Mat4 rotationY(float a) {
    Mat4 r = identity();
    float c = std::cos(a), s = std::sin(a);
    r.m[0][0] = c; r.m[0][2] = s;
    r.m[2][0] = -s; r.m[2][2] = c;
    return r;
  }
  static Mat4 rotationZ(float a) {
    Mat4 r = identity();
    float c = std::cos(a), s = std::sin(a);
    r.m[0][0] = c; r.m[0][1] = -s;
    r.m[1][0] = s; r.m[1][1] = c;
    return r;
  }
};

static Mat4 operator*(const Mat4& a, const Mat4& b) {
  Mat4 r;
  for (int i = 0; i < 4; i++) {
    for (int j = 0; j < 4; j++) {
      float sum = 0;
      for (int k = 0; k < 4; k++) sum += a.m[i][k] * b.m[k][j];
      r.m[i][j] = sum;
    }
  }
  return r;
}
static Vec3 transformPoint(const Mat4& m, const Vec3& p) {
  return {
    m.m[0][0] * p.x + m.m[0][1] * p.y + m.m[0][2] * p.z + m.m[0][3],
    m.m[1][0] * p.x + m.m[1][1] * p.y + m.m[1][2] * p.z + m.m[1][3],
    m.m[2][0] * p.x + m.m[2][1] * p.y + m.m[2][2] * p.z + m.m[2][3],
  };
}
static Vec3 transformDirection(const Mat4& m, const Vec3& p) {
  return normalize({
    m.m[0][0] * p.x + m.m[0][1] * p.y + m.m[0][2] * p.z,
    m.m[1][0] * p.x + m.m[1][1] * p.y + m.m[1][2] * p.z,
    m.m[2][0] * p.x + m.m[2][1] * p.y + m.m[2][2] * p.z,
  });
}

enum class TextureKind { None, Checker, Stripes, Stone, Noise, Planks, Tiles, Water };

struct Material {
  Color albedo{1, 1, 1};
  Color emissive{0, 0, 0};
  float alpha = 1.0f;
  float specular = 0.12f;
  float textureScale = 4.0f;
  TextureKind texture = TextureKind::None;
  bool additive = false;
  bool castShadow = true;
  bool receiveShadow = true;
};

struct Vertex {
  Vec3 pos;
  Vec3 normal{0, 1, 0};
  Color color{1, 1, 1};
  Vec2 uv;
};

struct Triangle {
  std::array<Vertex, 3> v;
  Material material;
};

struct Mesh {
  std::vector<Triangle> triangles;
};

static void addTriangle(Mesh& mesh, Vertex a, Vertex b, Vertex c, const Material& material) {
  mesh.triangles.push_back(Triangle{{a, b, c}, material});
}

static Vec3 faceNormal(const Vec3& a, const Vec3& b, const Vec3& c) {
  return normalize(cross(b - a, c - a));
}

static void addQuad(Mesh& mesh, Vec3 a, Vec3 b, Vec3 c, Vec3 d,
                    const Material& material, Color color = {1, 1, 1}) {
  Vec3 n = faceNormal(a, b, c);
  Vertex va{a, n, color, {0, 0}};
  Vertex vb{b, n, color, {1, 0}};
  Vertex vc{c, n, color, {1, 1}};
  Vertex vd{d, n, color, {0, 1}};
  addTriangle(mesh, va, vb, vc, material);
  addTriangle(mesh, va, vc, vd, material);
}

static Mesh makeBox(const Material& material, Color color = {1, 1, 1}) {
  Mesh mesh;
  Vec3 p[8] = {
    {-0.5f,-0.5f,-0.5f}, {0.5f,-0.5f,-0.5f}, {0.5f,0.5f,-0.5f}, {-0.5f,0.5f,-0.5f},
    {-0.5f,-0.5f, 0.5f}, {0.5f,-0.5f, 0.5f}, {0.5f,0.5f, 0.5f}, {-0.5f,0.5f, 0.5f},
  };
  addQuad(mesh, p[4], p[5], p[6], p[7], material, color); // front
  addQuad(mesh, p[1], p[0], p[3], p[2], material, color); // back
  addQuad(mesh, p[0], p[4], p[7], p[3], material, color); // left
  addQuad(mesh, p[5], p[1], p[2], p[6], material, color); // right
  addQuad(mesh, p[7], p[6], p[2], p[3], material, color); // top
  addQuad(mesh, p[0], p[1], p[5], p[4], material, color); // bottom
  return mesh;
}

static Mesh makeSphere(const Material& material, int rings = 14, int segments = 20,
                       Color color = {1, 1, 1}) {
  Mesh mesh;
  const float pi = 3.14159265358979323846f;
  auto point = [&](int ring, int segment) {
    float phi = pi * ring / rings;
    float theta = 2.0f * pi * segment / segments;
    Vec3 p{std::sin(phi) * std::cos(theta), std::cos(phi),
           std::sin(phi) * std::sin(theta)};
    return Vertex{p * 0.5f, normalize(p), color,
                  {segment / float(segments), ring / float(rings)}};
  };
  for (int r = 0; r < rings; r++) {
    for (int s = 0; s < segments; s++) {
      Vertex a = point(r, s), b = point(r, s + 1);
      Vertex c = point(r + 1, s + 1), d = point(r + 1, s);
      addTriangle(mesh, a, b, c, material);
      addTriangle(mesh, a, c, d, material);
    }
  }
  return mesh;
}

static Mesh makeCylinder(const Material& material, int segments = 18,
                         Color color = {1, 1, 1}) {
  Mesh mesh;
  const float pi = 3.14159265358979323846f;
  for (int i = 0; i < segments; i++) {
    float a0 = 2 * pi * i / segments;
    float a1 = 2 * pi * (i + 1) / segments;
    Vec3 n0{std::cos(a0), 0, std::sin(a0)};
    Vec3 n1{std::cos(a1), 0, std::sin(a1)};
    Vertex b0{{n0.x * 0.5f, -0.5f, n0.z * 0.5f}, n0, color, {i / float(segments), 0}};
    Vertex b1{{n1.x * 0.5f, -0.5f, n1.z * 0.5f}, n1, color, {(i + 1) / float(segments), 0}};
    Vertex t1{{n1.x * 0.5f, 0.5f, n1.z * 0.5f}, n1, color, {(i + 1) / float(segments), 1}};
    Vertex t0{{n0.x * 0.5f, 0.5f, n0.z * 0.5f}, n0, color, {i / float(segments), 1}};
    addTriangle(mesh, b0, b1, t1, material);
    addTriangle(mesh, b0, t1, t0, material);
    Vertex centerTop{{0, 0.5f, 0}, {0, 1, 0}, color, {0.5f, 0.5f}};
    Vertex centerBottom{{0, -0.5f, 0}, {0, -1, 0}, color, {0.5f, 0.5f}};
    addTriangle(mesh, centerTop, t0, t1, material);
    addTriangle(mesh, centerBottom, b1, b0, material);
  }
  return mesh;
}

static Mesh makeCone(const Material& material, int segments = 18,
                     Color color = {1, 1, 1}) {
  Mesh mesh;
  const float pi = 3.14159265358979323846f;
  Vertex apex{{0, 0.5f, 0}, {0, 1, 0}, color, {0.5f, 1}};
  for (int i = 0; i < segments; i++) {
    float a0 = 2 * pi * i / segments;
    float a1 = 2 * pi * (i + 1) / segments;
    Vec3 p0{std::cos(a0) * 0.5f, -0.5f, std::sin(a0) * 0.5f};
    Vec3 p1{std::cos(a1) * 0.5f, -0.5f, std::sin(a1) * 0.5f};
    Vec3 n = faceNormal(p0, p1, apex.pos);
    Vertex b0{p0, n, color, {i / float(segments), 0}};
    Vertex b1{p1, n, color, {(i + 1) / float(segments), 0}};
    Vertex top = apex;
    top.normal = n;
    addTriangle(mesh, b0, b1, top, material);
    Vertex center{{0, -0.5f, 0}, {0, -1, 0}, color, {0.5f, 0.5f}};
    addTriangle(mesh, center, b1, b0, material);
  }
  return mesh;
}

static Mesh makePrismRoof(const Material& material, Color color = {1, 1, 1}) {
  Mesh mesh;
  Vec3 a{-0.5f,-0.5f,-0.5f}, b{0.5f,-0.5f,-0.5f};
  Vec3 c{0.5f,-0.5f,0.5f}, d{-0.5f,-0.5f,0.5f};
  Vec3 e{0,0.5f,-0.5f}, f{0,0.5f,0.5f};
  addQuad(mesh, d, c, f, f, material, color);
  addQuad(mesh, b, a, e, e, material, color);
  addQuad(mesh, a, d, f, e, material, color);
  addQuad(mesh, c, b, e, f, material, color);
  addQuad(mesh, a, b, c, d, material, color);
  return mesh;
}

static void appendMesh(std::vector<Triangle>& scene, const Mesh& mesh, const Mat4& model) {
  for (Triangle tri : mesh.triangles) {
    for (Vertex& v : tri.v) {
      v.pos = transformPoint(model, v.pos);
      v.normal = transformDirection(model, v.normal);
    }
    scene.push_back(tri);
  }
}

struct PointLight {
  Vec3 pos;
  Color color;
  float intensity = 1.0f;
  float range = 8.0f;
};

struct Camera {
  Vec3 eye;
  Vec3 target;
  Vec3 right;
  Vec3 up;
  Vec3 forward;
  float fovRadians = 0.84f;

  void lookAt(Vec3 eye_, Vec3 target_) {
    eye = eye_;
    target = target_;
    forward = normalize(target - eye);
    right = normalize(cross(forward, Vec3{0, 1, 0}));
    up = cross(right, forward);
  }
};

struct FrameBuffer {
  int width = 0;
  int height = 0;
  std::vector<Color> color;
  std::vector<float> depth;
  std::vector<Vec3> normal;
  std::vector<Vec3> world;

  FrameBuffer(int w, int h) : width(w), height(h),
      color(w * h), depth(w * h, std::numeric_limits<float>::infinity()),
      normal(w * h), world(w * h) {}

  void clearSky(float time) {
    Color top = hexColor(0x1d3461);
    Color horizon = hexColor(0xff9e57);
    Color low = hexColor(0x3d2b52);
    for (int y = 0; y < height; y++) {
      float t = y / float(height - 1);
      Color c = t < 0.62f ? mixColor(top, horizon, smoothstep(0.05f, 0.62f, t))
                          : mixColor(horizon, low, smoothstep(0.62f, 1.0f, t));
      for (int x = 0; x < width; x++) {
        float dx = x / float(width) - 0.72f;
        float dy = y / float(height) - 0.30f;
        float sun = std::exp(-(dx * dx + dy * dy) * 55.0f);
        Color pixel = c + hexColor(0xffd27a) * (sun * 2.4f);
        // Sparse deterministic stars in the upper sky.
        uint32_t hash = (x * 374761393u + y * 668265263u) ^ 0x9e3779b9u;
        hash = (hash ^ (hash >> 13)) * 1274126177u;
        if (t < 0.42f && (hash & 0xffff) < 18) {
          float twinkle = 0.55f + 0.45f * std::sin(time * 3.0f + (hash & 31));
          pixel += Color{0.8f, 0.85f, 1.0f} * (0.35f * twinkle * (1.0f - t / 0.42f));
        }
        color[y * width + x] = pixel;
        depth[y * width + x] = std::numeric_limits<float>::infinity();
        normal[y * width + x] = {0, 0, 0};
        world[y * width + x] = {0, 0, 0};
      }
    }
  }
};

static float hash2(float x, float y) {
  uint32_t h = uint32_t(int32_t(x) * 374761393 + int32_t(y) * 668265263);
  h = (h ^ (h >> 13)) * 1274126177u;
  return (h & 0xffffff) / float(0xffffff);
}
static float valueNoise(float x, float y) {
  float ix = std::floor(x), iy = std::floor(y);
  float fx = x - ix, fy = y - iy;
  float ux = fx * fx * (3.0f - 2.0f * fx);
  float uy = fy * fy * (3.0f - 2.0f * fy);
  return lerpf(lerpf(hash2(ix, iy), hash2(ix + 1, iy), ux),
               lerpf(hash2(ix, iy + 1), hash2(ix + 1, iy + 1), ux), uy);
}

static Color sampleProceduralTexture(TextureKind kind, Vec2 uv, float scale,
                                     const Vec3& world) {
  if (kind == TextureKind::None) return {1, 1, 1};
  float u = uv.x * scale;
  float v = uv.y * scale;
  if (kind == TextureKind::Noise) {
    // World-space breakup so large flat areas stop looking airbrushed.
    float n = valueNoise(world.x * scale, world.z * scale) * 0.65f +
              valueNoise(world.x * scale * 3.1f + 17.0f,
                         world.z * scale * 3.1f - 9.0f) * 0.35f;
    float shade = 0.82f + n * 0.36f;
    return {shade, shade * (0.97f + n * 0.05f), shade * 0.94f};
  }
  if (kind == TextureKind::Water) {
    float wave = valueNoise(world.x * 0.55f, world.z * 0.55f) * 0.6f +
                 valueNoise(world.x * 1.7f + 31.0f, world.z * 1.7f) * 0.4f;
    float shade = 0.78f + wave * 0.5f;
    return {shade * 0.82f, shade * 0.95f, shade * 1.08f};
  }
  if (kind == TextureKind::Planks) {
    float plank = std::floor(v * 2.0f);
    float seam = (v * 2.0f - plank) < 0.07f ? 0.62f : 1.0f;
    float grain = 0.88f + valueNoise(u * 3.0f, plank * 7.0f) * 0.24f;
    float shade = seam * grain;
    return {shade, shade * 0.96f, shade * 0.9f};
  }
  if (kind == TextureKind::Tiles) {
    float row = std::floor(v * 2.0f);
    float offset = std::fmod(row, 2.0f) * 0.5f;
    float fu = (u + offset) - std::floor(u + offset);
    float fv = (v * 2.0f) - row;
    float seam = (fu < 0.05f || fv < 0.09f) ? 0.58f : 1.0f;
    float shade = seam * (0.9f + hash2(std::floor(u + offset), row) * 0.18f);
    return {shade * 0.94f, shade, shade * 1.05f};
  }
  if (kind == TextureKind::Checker) {
    int cell = (int(std::floor(u)) + int(std::floor(v))) & 1;
    return cell ? Color{0.96f, 0.98f, 0.96f} : Color{1.03f, 1.02f, 1.0f};
  }
  if (kind == TextureKind::Stripes) {
    float stripe = 0.9f + 0.1f * std::sin(v * 6.28318f);
    return {stripe, stripe * 0.97f, stripe * 0.93f};
  }
  // Stone: block pattern with darker mortar lines.
  float row = std::floor(v);
  float offset = std::fmod(row, 2.0f) * 0.5f;
  float fu = (u + offset) - std::floor(u + offset);
  float fv = v - std::floor(v);
  float mortar = (fu < 0.06f || fv < 0.08f) ? 0.55f : 1.0f;
  float variation = 0.88f + hash2(std::floor(u + offset), row) * 0.22f;
  float shade = mortar * variation;
  return {shade, shade, shade * 1.03f};
}

struct ProjectedVertex {
  Vec2 screen;
  float depth = 0;
  float invDepth = 0;
  Vec3 world;
  Vec3 normal;
  Color color;
  Vec2 uv;
};

struct Renderer {
  FrameBuffer& fb;
  Camera camera;
  std::vector<PointLight> lights;
  // Low warm sun from the upper right, matching the sky glow.
  Vec3 sunDirection = normalize(Vec3{0.55f, 0.72f, 0.42f});
  Color sunColor = hexColor(0xffc98a);
  Color skyAmbient = hexColor(0x5f7fb8);
  Color groundAmbient = hexColor(0x4a5d3a);
  Color fogColor = hexColor(0xe08a5f);

  // Directional shadow map (orthographic, PCF sampled).
  static constexpr int kShadowSize = 768;
  static constexpr float kShadowExtent = 15.0f;
  std::vector<float> shadowDepth;
  Vec3 lightRight{1, 0, 0}, lightUp{0, 1, 0}, lightForward{0, 0, 1};
  Vec3 lightCenter{0, 0, 0};

  void buildShadowMap(const std::vector<Triangle>& scene) {
    shadowDepth.assign(kShadowSize * kShadowSize,
                       std::numeric_limits<float>::infinity());
    lightForward = normalize(lightCenter - (lightCenter + sunDirection * 30.0f));
    lightRight = normalize(cross(lightForward, Vec3{0, 1, 0}));
    lightUp = cross(lightRight, lightForward);
    auto toLight = [&](const Vec3& p, float& lx, float& ly, float& lz) {
      Vec3 rel = p - lightCenter;
      lx = dot(rel, lightRight);
      ly = dot(rel, lightUp);
      lz = dot(rel, lightForward);
    };
    for (const Triangle& tri : scene) {
      if (!tri.material.castShadow || tri.material.alpha < 0.999f ||
          tri.material.additive) continue;
      float sx[3], sy[3], sz[3];
      for (int i = 0; i < 3; i++) {
        float lx, ly, lz;
        toLight(tri.v[i].pos, lx, ly, lz);
        sx[i] = (lx / kShadowExtent * 0.5f + 0.5f) * kShadowSize;
        sy[i] = (0.5f - ly / kShadowExtent * 0.5f) * kShadowSize;
        sz[i] = lz;
      }
      float area = (sx[1] - sx[0]) * (sy[2] - sy[0]) -
                   (sy[1] - sy[0]) * (sx[2] - sx[0]);
      if (std::abs(area) < 0.001f) continue;
      int minX = std::max(0, int(std::floor(std::min({sx[0], sx[1], sx[2]}))));
      int maxX = std::min(kShadowSize - 1,
                          int(std::ceil(std::max({sx[0], sx[1], sx[2]}))));
      int minY = std::max(0, int(std::floor(std::min({sy[0], sy[1], sy[2]}))));
      int maxY = std::min(kShadowSize - 1,
                          int(std::ceil(std::max({sy[0], sy[1], sy[2]}))));
      auto edge = [](float ax, float ay, float bx, float by, float px, float py) {
        return (bx - ax) * (py - ay) - (by - ay) * (px - ax);
      };
      for (int y = minY; y <= maxY; y++) {
        for (int x = minX; x <= maxX; x++) {
          float px = x + 0.5f, py = y + 0.5f;
          float w0 = edge(sx[1], sy[1], sx[2], sy[2], px, py) / area;
          float w1 = edge(sx[2], sy[2], sx[0], sy[0], px, py) / area;
          float w2 = 1.0f - w0 - w1;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          float depth = w0 * sz[0] + w1 * sz[1] + w2 * sz[2];
          float& stored = shadowDepth[y * kShadowSize + x];
          if (depth < stored) stored = depth;
        }
      }
    }
  }

  float shadowFactor(const Vec3& world, const Vec3& normal) const {
    if (shadowDepth.empty()) return 1.0f;
    Vec3 rel = world - lightCenter;
    float lx = dot(rel, lightRight);
    float ly = dot(rel, lightUp);
    float lz = dot(rel, lightForward);
    float u = (lx / kShadowExtent * 0.5f + 0.5f) * kShadowSize;
    float v = (0.5f - ly / kShadowExtent * 0.5f) * kShadowSize;
    if (u < 1 || v < 1 || u > kShadowSize - 2 || v > kShadowSize - 2) return 1.0f;
    float slope = 1.0f - std::max(0.0f, dot(normal, sunDirection));
    float bias = 0.035f + slope * 0.12f;
    float lit = 0.0f;
    for (int dy = -1; dy <= 1; dy++) {
      for (int dx = -1; dx <= 1; dx++) {
        int x = int(u) + dx, y = int(v) + dy;
        float stored = shadowDepth[y * kShadowSize + x];
        lit += (lz - bias <= stored) ? 1.0f : 0.0f;
      }
    }
    return lit / 9.0f;
  }
  size_t trianglesSubmitted = 0;
  size_t trianglesDrawn = 0;
  size_t pixelsShaded = 0;

  explicit Renderer(FrameBuffer& framebuffer) : fb(framebuffer) {}

  bool project(const Vertex& v, ProjectedVertex& out) const {
    Vec3 rel = v.pos - camera.eye;
    float viewX = dot(rel, camera.right);
    float viewY = dot(rel, camera.up);
    float viewDepth = dot(rel, camera.forward);
    if (viewDepth < 0.12f) return false;
    float focal = 1.0f / std::tan(camera.fovRadians * 0.5f);
    float aspect = fb.width / float(fb.height);
    float ndcX = (viewX * focal / aspect) / viewDepth;
    float ndcY = (viewY * focal) / viewDepth;
    out.screen = {(ndcX * 0.5f + 0.5f) * fb.width,
                  (0.5f - ndcY * 0.5f) * fb.height};
    out.depth = viewDepth;
    out.invDepth = 1.0f / viewDepth;
    out.world = v.pos;
    out.normal = normalize(v.normal);
    out.color = v.color;
    out.uv = v.uv;
    return true;
  }

  Color shade(const Triangle& tri, const Vec3& world, const Vec3& normal,
              const Color& vertexColor, Vec2 uv, float depth) const {
    Color base = tri.material.albedo * vertexColor *
                 sampleProceduralTexture(tri.material.texture, uv,
                                         tri.material.textureScale, world);
    Vec3 n = normalize(normal);
    Vec3 viewDir = normalize(camera.eye - world);

    // Hemisphere ambient: cool sky from above, warm-green bounce from below.
    float hemi = n.y * 0.5f + 0.5f;
    Color ambient = mixColor(groundAmbient, skyAmbient, hemi);
    Color result = base * ambient * 0.72f;

    float shadow = tri.material.receiveShadow ? shadowFactor(world, n) : 1.0f;
    // Wrap lighting softens the terminator on stylized shapes.
    float diffuse = clampf((dot(n, sunDirection) + 0.34f) / 1.34f, 0.0f, 1.0f);
    diffuse = diffuse * diffuse;
    Vec3 halfDir = normalize(sunDirection + viewDir);
    float specular = std::pow(std::max(0.0f, dot(n, halfDir)), 48.0f) *
                     tri.material.specular;
    result += base * sunColor * (diffuse * 2.05f * shadow);
    result += sunColor * (specular * shadow);

    // Contact gradient: vertical surfaces darken where they meet the ground.
    if (std::abs(n.y) < 0.65f) {
      float contact = 0.68f + 0.32f * smoothstep(0.0f, 1.15f, world.y);
      result = result * contact;
    }

    // Cool rim from the sky separates silhouettes from the background.
    float rim = std::pow(1.0f - std::max(0.0f, dot(n, viewDir)), 3.0f);
    result += skyAmbient * (rim * 0.16f);

    for (const PointLight& light : lights) {
      Vec3 toLight = light.pos - world;
      float dist = length(toLight);
      if (dist > light.range) continue;
      Vec3 l = toLight / std::max(dist, 1e-5f);
      float attenuation = std::pow(clampf(1.0f - dist / light.range, 0.0f, 1.0f), 2.0f);
      float diff = std::max(0.0f, dot(n, l));
      result += base * light.color * (diff * attenuation * light.intensity);
    }

    result += tri.material.emissive;
    float fog = smoothstep(19.0f, 52.0f, depth) * 0.52f;
    return mixColor(result, fogColor, fog);
  }

  void drawTriangle(const Triangle& tri) {
    trianglesSubmitted++;
    std::array<ProjectedVertex, 3> p;
    for (int i = 0; i < 3; i++) {
      if (!project(tri.v[i], p[i])) return;
    }

    float area = (p[1].screen.x - p[0].screen.x) * (p[2].screen.y - p[0].screen.y) -
                 (p[1].screen.y - p[0].screen.y) * (p[2].screen.x - p[0].screen.x);
    if (std::abs(area) < 0.001f) return;

    int minX = std::max(0, int(std::floor(std::min({p[0].screen.x, p[1].screen.x, p[2].screen.x}))));
    int maxX = std::min(fb.width - 1, int(std::ceil(std::max({p[0].screen.x, p[1].screen.x, p[2].screen.x}))));
    int minY = std::max(0, int(std::floor(std::min({p[0].screen.y, p[1].screen.y, p[2].screen.y}))));
    int maxY = std::min(fb.height - 1, int(std::ceil(std::max({p[0].screen.y, p[1].screen.y, p[2].screen.y}))));
    if (minX > maxX || minY > maxY) return;
    trianglesDrawn++;

    auto edge = [](Vec2 a, Vec2 b, Vec2 point) {
      return (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x);
    };

    for (int y = minY; y <= maxY; y++) {
      for (int x = minX; x <= maxX; x++) {
        Vec2 point{x + 0.5f, y + 0.5f};
        float w0 = edge(p[1].screen, p[2].screen, point) / area;
        float w1 = edge(p[2].screen, p[0].screen, point) / area;
        float w2 = 1.0f - w0 - w1;
        if (w0 < -0.001f || w1 < -0.001f || w2 < -0.001f) continue;

        // Perspective-correct interpolation.
        float invDepth = w0 * p[0].invDepth + w1 * p[1].invDepth + w2 * p[2].invDepth;
        if (invDepth <= 0) continue;
        float depth = 1.0f / invDepth;
        int index = y * fb.width + x;
        bool transparent = tri.material.alpha < 0.999f || tri.material.additive;
        if (!transparent && depth >= fb.depth[index]) continue;
        if (transparent && depth > fb.depth[index] + 0.02f) continue;

        auto interpVec3 = [&](const Vec3& a, const Vec3& b, const Vec3& c) {
          return (a * (w0 * p[0].invDepth) + b * (w1 * p[1].invDepth) +
                  c * (w2 * p[2].invDepth)) * depth;
        };
        Vec3 world = interpVec3(p[0].world, p[1].world, p[2].world);
        Vec3 normal = interpVec3(p[0].normal, p[1].normal, p[2].normal);
        Color vertexColor{
          (p[0].color.r * w0 * p[0].invDepth + p[1].color.r * w1 * p[1].invDepth +
           p[2].color.r * w2 * p[2].invDepth) * depth,
          (p[0].color.g * w0 * p[0].invDepth + p[1].color.g * w1 * p[1].invDepth +
           p[2].color.g * w2 * p[2].invDepth) * depth,
          (p[0].color.b * w0 * p[0].invDepth + p[1].color.b * w1 * p[1].invDepth +
           p[2].color.b * w2 * p[2].invDepth) * depth,
        };
        Vec2 uv{
          (p[0].uv.x * w0 * p[0].invDepth + p[1].uv.x * w1 * p[1].invDepth +
           p[2].uv.x * w2 * p[2].invDepth) * depth,
          (p[0].uv.y * w0 * p[0].invDepth + p[1].uv.y * w1 * p[1].invDepth +
           p[2].uv.y * w2 * p[2].invDepth) * depth,
        };

        Color shaded = shade(tri, world, normal, vertexColor, uv, depth);
        if (tri.material.additive) {
          fb.color[index] += shaded * tri.material.alpha;
        } else if (transparent) {
          fb.color[index] = mixColor(fb.color[index], shaded, tri.material.alpha);
        } else {
          fb.color[index] = shaded;
          fb.depth[index] = depth;
          fb.normal[index] = normalize(normal);
          fb.world[index] = world;
        }
        pixelsShaded++;
      }
    }
  }

  void drawScene(const std::vector<Triangle>& scene) {
    buildShadowMap(scene);
    std::vector<const Triangle*> opaque;
    std::vector<const Triangle*> transparent;
    for (const Triangle& tri : scene) {
      if (tri.material.alpha < 0.999f || tri.material.additive) transparent.push_back(&tri);
      else opaque.push_back(&tri);
    }
    for (const Triangle* tri : opaque) drawTriangle(*tri);
    std::sort(transparent.begin(), transparent.end(), [&](const Triangle* a, const Triangle* b) {
      Vec3 ca = (a->v[0].pos + a->v[1].pos + a->v[2].pos) / 3.0f;
      Vec3 cb = (b->v[0].pos + b->v[1].pos + b->v[2].pos) / 3.0f;
      return length(ca - camera.eye) > length(cb - camera.eye);
    });
    for (const Triangle* tri : transparent) drawTriangle(*tri);
  }

  void drawParticles(const std::vector<Vec3>& positions, float time) {
    for (size_t i = 0; i < positions.size(); i++) {
      Vertex v;
      v.pos = positions[i];
      ProjectedVertex p;
      if (!project(v, p)) continue;
      int cx = int(p.screen.x), cy = int(p.screen.y);
      if (cx < 0 || cy < 0 || cx >= fb.width || cy >= fb.height) continue;
      if (p.depth > fb.depth[cy * fb.width + cx] + 0.05f) continue;
      int radius = std::max(1, int(64.0f / p.depth));
      float pulse = 0.65f + 0.35f * std::sin(time * 4.0f + i * 1.7f);
      Color glow = hexColor(0xffd76a) * (0.11f * pulse);
      for (int y = -radius; y <= radius; y++) {
        for (int x = -radius; x <= radius; x++) {
          int px = cx + x, py = cy + y;
          if (px < 0 || py < 0 || px >= fb.width || py >= fb.height) continue;
          float falloff = std::exp(-(x * x + y * y) / float(radius * radius + 1));
          fb.color[py * fb.width + px] += glow * falloff;
        }
      }
    }
  }
};

static void applyAmbientOcclusion(FrameBuffer& fb) {
  int w = fb.width, h = fb.height;
  std::vector<float> ao(w * h, 1.0f);
  const int offsets[12][2] = {
    {1,0},{-1,0},{0,1},{0,-1},{1,1},{-1,-1},{1,-1},{-1,1},
    {2,1},{-2,-1},{1,-2},{-1,2}
  };
  for (int y = 0; y < h; y++) {
    for (int x = 0; x < w; x++) {
      int i = y * w + x;
      float depth = fb.depth[i];
      if (!std::isfinite(depth)) continue;
      int radius = int(clampf(150.0f / depth, 3.0f, 16.0f));
      float occlusion = 0.0f;
      int samples = 0;
      for (auto& o : offsets) {
        int sx = x + o[0] * radius / 2;
        int sy = y + o[1] * radius / 2;
        if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
        float sampleDepth = fb.depth[sy * w + sx];
        if (!std::isfinite(sampleDepth)) continue;
        samples++;
        float diff = depth - sampleDepth;
        // A nearer surface beside this pixel blocks ambient light.
        if (diff > 0.04f && diff < 1.6f) {
          float range = 1.0f - diff / 1.6f;
          float normalWeight =
              0.45f + 0.55f * std::max(0.0f, dot(fb.normal[i],
                                                  fb.normal[sy * w + sx]));
          occlusion += range * normalWeight;
        }
      }
      if (samples > 0) {
        ao[i] = clampf(1.0f - (occlusion / samples) * 1.15f, 0.42f, 1.0f);
      }
    }
  }
  // Small blur so AO does not look like noise.
  std::vector<float> blurred = ao;
  for (int y = 1; y < h - 1; y++) {
    for (int x = 1; x < w - 1; x++) {
      int i = y * w + x;
      blurred[i] = (ao[i] * 4.0f + ao[i - 1] + ao[i + 1] +
                    ao[i - w] + ao[i + w]) / 8.0f;
    }
  }
  for (int i = 0; i < w * h; i++) fb.color[i] = fb.color[i] * blurred[i];
}

static Color acesToneMap(Color c) {
  auto curve = [](float v) {
    v = std::max(0.0f, v);
    return clampf((v * (2.51f * v + 0.03f)) /
                      (v * (2.43f * v + 0.59f) + 0.14f),
                  0.0f, 1.0f);
  };
  return {curve(c.r), curve(c.g), curve(c.b)};
}

static void postProcess(FrameBuffer& fb) {
  applyAmbientOcclusion(fb);
  int w = fb.width, h = fb.height;
  // Bloom is computed at half resolution: visually similar, roughly 4x cheaper.
  int bw = std::max(1, w / 2), bh = std::max(1, h / 2);
  std::vector<Color> bright(bw * bh);
  for (int y = 0; y < bh; y++) {
    for (int x = 0; x < bw; x++) {
      Color c = fb.color[(y * 2) * w + x * 2];
      float luminance = c.r * 0.2126f + c.g * 0.7152f + c.b * 0.0722f;
      float amount = smoothstep(0.85f, 1.8f, luminance);
      bright[y * bw + x] = c * amount;
    }
  }

  std::vector<Color> temp(bw * bh);
  const int radius = 6;
  for (int pass = 0; pass < 2; pass++) {
    for (int y = 0; y < bh; y++) {
      for (int x = 0; x < bw; x++) {
        Color sum{0, 0, 0};
        for (int k = -radius; k <= radius; k++) {
          int sx = pass == 0 ? int(clampf(x + k, 0, bw - 1)) : x;
          int sy = pass == 0 ? y : int(clampf(y + k, 0, bh - 1));
          sum += bright[sy * bw + sx];
        }
        temp[y * bw + x] = sum * (1.0f / (radius * 2 + 1));
      }
    }
    bright.swap(temp);
  }

  for (int y = 0; y < h; y++) {
    for (int x = 0; x < w; x++) {
      int i = y * w + x;
      float bx = clampf(x * 0.5f - 0.5f, 0.0f, bw - 1.001f);
      float by = clampf(y * 0.5f - 0.5f, 0.0f, bh - 1.001f);
      int bx0 = int(bx), by0 = int(by);
      float bfx = bx - bx0, bfy = by - by0;
      Color bloom = mixColor(
          mixColor(bright[by0 * bw + bx0], bright[by0 * bw + bx0 + 1], bfx),
          mixColor(bright[(by0 + 1) * bw + bx0],
                   bright[(by0 + 1) * bw + bx0 + 1], bfx),
          bfy);
      Color c = fb.color[i] + bloom * 0.55f;
      float nx = x / float(w) * 2.0f - 1.0f;
      float ny = y / float(h) * 2.0f - 1.0f;
      float vignette = 1.0f - 0.24f * smoothstep(0.5f, 1.4f, std::sqrt(nx * nx + ny * ny));
      c = c * (vignette * 1.02f); // exposure
      c = acesToneMap(c);
      // Saturation + gentle contrast, applied in display space.
      float luma = c.r * 0.2126f + c.g * 0.7152f + c.b * 0.0722f;
      c = {luma + (c.r - luma) * 1.08f,
           luma + (c.g - luma) * 1.08f,
           luma + (c.b - luma) * 1.08f};
      auto contrast = [](float v) {
        return clampf((v - 0.5f) * 1.06f + 0.5f, 0.0f, 1.0f);
      };
      fb.color[i] = {contrast(c.r), contrast(c.g), contrast(c.b)};
    }
  }

  // FXAA-style edge smoothing: blend only where luminance jumps.
  std::vector<Color> source = fb.color;
  auto lumaOf = [](const Color& c) {
    return c.r * 0.2126f + c.g * 0.7152f + c.b * 0.0722f;
  };
  for (int y = 1; y < h - 1; y++) {
    for (int x = 1; x < w - 1; x++) {
      int i = y * w + x;
      float center = lumaOf(source[i]);
      float mn = center, mx = center;
      Color avg{0, 0, 0};
      for (int dy = -1; dy <= 1; dy++) {
        for (int dx = -1; dx <= 1; dx++) {
          if (dx == 0 && dy == 0) continue;
          Color n = source[(y + dy) * w + x + dx];
          float l = lumaOf(n);
          mn = std::min(mn, l);
          mx = std::max(mx, l);
          avg += n;
        }
      }
      if (mx - mn > 0.09f) {
        avg = avg * (1.0f / 8.0f);
        fb.color[i] = mixColor(source[i], avg, 0.42f);
      }
    }
  }
}

// Minimal PNG writer using stored DEFLATE blocks. Larger than compressed PNG,
// but avoids making the experiment depend on an image library.
static uint32_t crc32(const uint8_t* data, size_t size) {
  uint32_t crc = 0xffffffffu;
  for (size_t i = 0; i < size; i++) {
    crc ^= data[i];
    for (int bit = 0; bit < 8; bit++) {
      crc = (crc >> 1) ^ (0xedb88320u & (0u - (crc & 1u)));
    }
  }
  return crc ^ 0xffffffffu;
}
static void writeBE32(std::ofstream& out, uint32_t value) {
  uint8_t bytes[4] = {uint8_t(value >> 24), uint8_t(value >> 16),
                      uint8_t(value >> 8), uint8_t(value)};
  out.write(reinterpret_cast<char*>(bytes), 4);
}
static void writeChunk(std::ofstream& out, const char type[4],
                       const std::vector<uint8_t>& data) {
  writeBE32(out, uint32_t(data.size()));
  out.write(type, 4);
  if (!data.empty()) out.write(reinterpret_cast<const char*>(data.data()), data.size());
  std::vector<uint8_t> crcData(type, type + 4);
  crcData.insert(crcData.end(), data.begin(), data.end());
  writeBE32(out, crc32(crcData.data(), crcData.size()));
}
static bool writePng(const fs::path& path, const FrameBuffer& fb) {
  std::ofstream out(path, std::ios::binary);
  if (!out) return false;
  const uint8_t signature[8] = {137, 80, 78, 71, 13, 10, 26, 10};
  out.write(reinterpret_cast<const char*>(signature), 8);

  std::vector<uint8_t> ihdr;
  auto append32 = [&](uint32_t v) {
    ihdr.push_back(uint8_t(v >> 24)); ihdr.push_back(uint8_t(v >> 16));
    ihdr.push_back(uint8_t(v >> 8)); ihdr.push_back(uint8_t(v));
  };
  append32(uint32_t(fb.width));
  append32(uint32_t(fb.height));
  ihdr.insert(ihdr.end(), {8, 2, 0, 0, 0}); // 8-bit RGB
  writeChunk(out, "IHDR", ihdr);

  std::vector<uint8_t> raw;
  raw.reserve((fb.width * 3 + 1) * fb.height);
  for (int y = 0; y < fb.height; y++) {
    raw.push_back(0); // filter: none
    for (int x = 0; x < fb.width; x++) {
      Color c = fb.color[y * fb.width + x];
      auto encode = [](float v) {
        v = clampf(v, 0.0f, 1.0f);
        float srgb = v <= 0.0031308f ? v * 12.92f
                                     : 1.055f * std::pow(v, 1.0f / 2.4f) - 0.055f;
        return uint8_t(std::round(clampf(srgb, 0.0f, 1.0f) * 255.0f));
      };
      raw.push_back(encode(c.r));
      raw.push_back(encode(c.g));
      raw.push_back(encode(c.b));
    }
  }

  std::vector<uint8_t> zlib;
  zlib.push_back(0x78);
  zlib.push_back(0x01);
  size_t offset = 0;
  while (offset < raw.size()) {
    size_t block = std::min<size_t>(65535, raw.size() - offset);
    bool finalBlock = offset + block == raw.size();
    zlib.push_back(finalBlock ? 1 : 0);
    zlib.push_back(uint8_t(block));
    zlib.push_back(uint8_t(block >> 8));
    uint16_t inverse = uint16_t(~uint16_t(block));
    zlib.push_back(uint8_t(inverse));
    zlib.push_back(uint8_t(inverse >> 8));
    zlib.insert(zlib.end(), raw.begin() + offset, raw.begin() + offset + block);
    offset += block;
  }
  uint32_t adlerA = 1, adlerB = 0;
  for (uint8_t byte : raw) {
    adlerA = (adlerA + byte) % 65521;
    adlerB = (adlerB + adlerA) % 65521;
  }
  uint32_t adler = (adlerB << 16) | adlerA;
  zlib.push_back(uint8_t(adler >> 24));
  zlib.push_back(uint8_t(adler >> 16));
  zlib.push_back(uint8_t(adler >> 8));
  zlib.push_back(uint8_t(adler));
  writeChunk(out, "IDAT", zlib);
  writeChunk(out, "IEND", {});
  return bool(out);
}

static Material mat(uint32_t color, float specular = 0.12f,
                    TextureKind texture = TextureKind::None, float textureScale = 4.0f) {
  Material m;
  m.albedo = hexColor(color);
  m.specular = specular;
  m.texture = texture;
  m.textureScale = textureScale;
  return m;
}

static void addGround(std::vector<Triangle>& scene) {
  Material grass = mat(0x38663c, 0.03f, TextureKind::Noise, 0.42f);
  grass.castShadow = false;
  const int rings = 10;
  const int segments = 56;
  const float radius = 11.5f;
  const float pi = 3.14159265358979323846f;
  auto vertex = [&](int ring, int segment) {
    float r = radius * ring / rings;
    float a = 2 * pi * segment / segments;
    float edgeLift = ring == rings ? -0.75f : 0.0f;
    float shade = 0.96f + 0.04f * std::sin(segment * 2.7f + ring);
    return Vertex{{std::cos(a) * r, edgeLift, std::sin(a) * r},
                  {0, 1, 0}, {shade, shade, shade},
                  {segment / float(segments), ring / float(rings)}};
  };
  for (int ring = 0; ring < rings; ring++) {
    for (int segment = 0; segment < segments; segment++) {
      Vertex a = vertex(ring, segment);
      Vertex b = vertex(ring, segment + 1);
      Vertex c = vertex(ring + 1, segment + 1);
      Vertex d = vertex(ring + 1, segment);
      Triangle t1{{a, c, b}, grass};
      Triangle t2{{a, d, c}, grass};
      scene.push_back(t1);
      scene.push_back(t2);
    }
  }

  // Sandy path.
  Material path = mat(0xb08d5a, 0.02f, TextureKind::Noise, 1.4f);
  path.castShadow = false;
  Mesh pathMesh;
  addQuad(pathMesh, {-1.05f,0.025f,8.8f}, {1.05f,0.025f,8.8f},
          {0.72f,0.025f,-3.8f}, {-0.72f,0.025f,-3.8f}, path);
  appendMesh(scene, pathMesh, Mat4::identity());

  // Water ring around the island.
  Material water = mat(0x2a7fa5, 0.85f, TextureKind::Water, 1.0f);
  water.alpha = 0.92f;
  water.castShadow = false;
  water.receiveShadow = false;
  water.emissive = hexColor(0x0d3a4d) * 0.45f;
  Mesh waterMesh;
  const int waterSegments = 64;
  for (int i = 0; i < waterSegments; i++) {
    float a0 = 2 * pi * i / waterSegments;
    float a1 = 2 * pi * (i + 1) / waterSegments;
    Vec3 inner0{std::cos(a0) * 10.8f, -0.48f, std::sin(a0) * 10.8f};
    Vec3 inner1{std::cos(a1) * 10.8f, -0.48f, std::sin(a1) * 10.8f};
    Vec3 outer1{std::cos(a1) * 24.0f, -0.48f, std::sin(a1) * 24.0f};
    Vec3 outer0{std::cos(a0) * 24.0f, -0.48f, std::sin(a0) * 24.0f};
    addQuad(waterMesh, inner0, inner1, outer1, outer0, water);
  }
  appendMesh(scene, waterMesh, Mat4::identity());
}

static void addTree(std::vector<Triangle>& scene, Vec3 pos, float scale) {
  Material trunk = mat(0x6d4426, 0.04f, TextureKind::Planks, 3.0f);
  Material leaves = mat(0x35734a, 0.05f, TextureKind::Noise, 1.8f);
  leaves.emissive = hexColor(0x1d4028) * 0.55f;
  Material leavesLight = mat(0x57995a, 0.05f, TextureKind::Noise, 1.8f);
  leavesLight.emissive = hexColor(0x2a5230) * 0.5f;
  appendMesh(scene, makeCylinder(trunk, 12),
             Mat4::translation(pos.x, pos.y + 0.65f * scale, pos.z) *
             Mat4::scale(0.34f * scale, 1.3f * scale, 0.34f * scale));
  appendMesh(scene, makeCone(leaves, 16),
             Mat4::translation(pos.x, pos.y + 1.85f * scale, pos.z) *
             Mat4::scale(1.75f * scale, 2.1f * scale, 1.75f * scale));
  appendMesh(scene, makeCone(leavesLight, 16),
             Mat4::translation(pos.x, pos.y + 2.75f * scale, pos.z) *
             Mat4::scale(1.25f * scale, 1.75f * scale, 1.25f * scale));
}

static void addLantern(std::vector<Triangle>& scene, std::vector<PointLight>& lights,
                       Vec3 pos, float time, int index) {
  Material post = mat(0x5d3a20, 0.05f, TextureKind::Planks, 3.0f);
  Material lamp = mat(0xffcf5c, 0.25f);
  lamp.castShadow = false;
  float bob = std::sin(time * 2.4f + index * 1.3f) * 0.045f;
  lamp.emissive = hexColor(0xffa63d) * (1.35f + 0.25f * std::sin(time * 5.0f + index));
  appendMesh(scene, makeCylinder(post, 10),
             Mat4::translation(pos.x, pos.y + 0.75f, pos.z) *
             Mat4::scale(0.13f, 1.5f, 0.13f));
  appendMesh(scene, makeSphere(lamp, 12, 16),
             Mat4::translation(pos.x, pos.y + 1.72f + bob, pos.z) *
             Mat4::scale(0.52f, 0.66f, 0.52f));
  lights.push_back(PointLight{{pos.x, pos.y + 1.72f + bob, pos.z},
                              hexColor(0xffb84d), 1.45f, 6.5f});
}

static void addDog(std::vector<Triangle>& scene, float time) {
  Material fur = mat(0xd98f35, 0.08f);
  Material furLight = mat(0xeaa94f, 0.08f);
  Material cream = mat(0xfff0d2, 0.06f);
  Material dark = mat(0x352417, 0.2f);
  Material scarf = mat(0xd63c31, 0.12f);

  float bob = std::abs(std::sin(time * 5.2f)) * 0.10f;
  Mat4 base = Mat4::translation(0.0f, 0.82f + bob, 2.55f) *
              Mat4::rotationY(-0.55f + std::sin(time * 0.7f) * 0.16f) *
              Mat4::scale(1.18f, 1.18f, 1.18f);

  // Body, head, snout, ears.
  appendMesh(scene, makeSphere(fur, 16, 22),
             base * Mat4::scale(1.55f, 1.05f, 1.0f));
  appendMesh(scene, makeSphere(furLight, 16, 22),
             base * Mat4::translation(0.82f, 0.48f, 0) *
             Mat4::scale(0.92f, 0.88f, 0.86f));
  appendMesh(scene, makeSphere(cream, 12, 18),
             base * Mat4::translation(1.22f, 0.34f, 0) *
             Mat4::scale(0.58f, 0.42f, 0.48f));
  appendMesh(scene, makeSphere(dark, 8, 12),
             base * Mat4::translation(1.48f, 0.42f, 0) *
             Mat4::scale(0.17f, 0.15f, 0.17f));
  for (float side : {-1.0f, 1.0f}) {
    appendMesh(scene, makeSphere(mat(0xc98535, 0.07f), 12, 16),
               base * Mat4::translation(0.68f, 0.48f, side * 0.42f) *
               Mat4::rotationX(side * 0.35f) *
               Mat4::scale(0.34f, 0.78f, 0.22f));
    appendMesh(scene, makeSphere(dark, 8, 12),
               base * Mat4::translation(1.08f, 0.62f, side * 0.27f) *
               Mat4::scale(0.11f, 0.11f, 0.11f));
  }

  // Legs.
  for (float x : {-0.48f, 0.48f}) {
    for (float z : {-0.32f, 0.32f}) {
      float swing = std::sin(time * 5.2f + (x > 0 ? 0 : 3.14159f) + (z > 0 ? 0.4f : 0)) * 0.16f;
      appendMesh(scene, makeCylinder(mat(0xc98535, 0.07f), 10),
                 base * Mat4::translation(x + swing, -0.62f, z) *
                 Mat4::rotationZ(swing * 0.7f) *
                 Mat4::scale(0.24f, 0.72f, 0.24f));
    }
  }

  // Tail and red scarf.
  appendMesh(scene, makeCylinder(fur, 10),
             base * Mat4::translation(-0.88f, 0.28f, 0) *
             Mat4::rotationZ(-0.9f + std::sin(time * 7.0f) * 0.22f) *
             Mat4::scale(0.20f, 0.85f, 0.20f));
  appendMesh(scene, makeCylinder(scarf, 18),
             base * Mat4::translation(0.58f, 0.28f, 0) *
             Mat4::rotationZ(1.35f) *
             Mat4::scale(0.62f, 0.28f, 0.62f));
  appendMesh(scene, makeBox(scarf),
             base * Mat4::translation(0.28f, 0.02f, 0.34f) *
             Mat4::rotationY(0.25f) * Mat4::rotationZ(0.35f) *
             Mat4::scale(0.72f, 0.16f, 0.30f));
}


static void addVegetation(std::vector<Triangle>& scene) {
  Material bush = mat(0x3a7a44, 0.04f, TextureKind::Noise, 2.2f);
  Material bushLight = mat(0x57995a, 0.04f, TextureKind::Noise, 2.2f);
  Material grassBlade = mat(0x5da354, 0.03f);
  grassBlade.castShadow = false;
  Material stone = mat(0x8a9299, 0.08f, TextureKind::Stone, 2.0f);
  Material fence = mat(0x7a5230, 0.05f, TextureKind::Planks, 2.0f);

  auto scatterPos = [](int i, float minRadius, float maxRadius) {
    float a = hash2(i * 1.37f, 4.2f) * 6.28318f;
    float r = minRadius + hash2(i * 2.11f, 9.7f) * (maxRadius - minRadius);
    return Vec3{std::cos(a) * r, 0, std::sin(a) * r};
  };
  auto clearOfPath = [](const Vec3& p) {
    if (std::abs(p.x) < 1.75f && p.z > -4.6f && p.z < 9.2f) return false;
    if (p.x > -8.2f && p.x < -3.4f && p.z > -3.6f && p.z < 0.8f) return false;
    return true;
  };

  // Bushes: flattened noisy spheres in two greens.
  for (int i = 0; i < 26; i++) {
    Vec3 pos = scatterPos(i + 100, 3.2f, 10.2f);
    if (!clearOfPath(pos)) continue;
    float scale = 0.55f + hash2(i, 3.3f) * 0.75f;
    appendMesh(scene, makeSphere(i % 2 ? bush : bushLight, 7, 10),
               Mat4::translation(pos.x, 0.28f * scale, pos.z) *
               Mat4::rotationY(hash2(i, 7.1f) * 3.14f) *
               Mat4::scale(1.25f * scale, 0.72f * scale, 1.05f * scale));
  }

  // Grass tufts: three crossed cones each, cheap but breaks the flat lawn.
  for (int i = 0; i < 130; i++) {
    Vec3 pos = scatterPos(i + 300, 1.8f, 10.6f);
    if (!clearOfPath(pos)) continue;
    for (int blade = 0; blade < 3; blade++) {
      float lean = (hash2(i * 3 + blade, 1.9f) - 0.5f) * 0.55f;
      float h = 0.34f + hash2(i + blade, 5.5f) * 0.3f;
      appendMesh(scene, makeCone(grassBlade, 5),
                 Mat4::translation(pos.x + lean * 0.12f, h * 0.5f,
                                   pos.z + (blade - 1) * 0.09f) *
                 Mat4::rotationZ(lean) *
                 Mat4::scale(0.16f, h, 0.16f));
    }
  }

  // Flowers: tiny emissive-ish heads on the lawn.
  const uint32_t flowerColors[4] = {0xff8fab, 0xffd166, 0xf4f1de, 0xc77dff};
  for (int i = 0; i < 70; i++) {
    Vec3 pos = scatterPos(i + 600, 2.0f, 10.4f);
    if (!clearOfPath(pos)) continue;
    Material flower = mat(flowerColors[i % 4], 0.1f);
    flower.castShadow = false;
    flower.emissive = hexColor(flowerColors[i % 4]) * 0.18f;
    appendMesh(scene, makeSphere(flower, 4, 6),
               Mat4::translation(pos.x, 0.16f, pos.z) *
               Mat4::scale(0.17f, 0.13f, 0.17f));
  }

  // Stepping stones down the path.
  for (int i = 0; i < 9; i++) {
    float z = 7.6f - i * 1.35f;
    float x = std::sin(i * 1.7f) * 0.28f;
    appendMesh(scene, makeCylinder(stone, 10),
               Mat4::translation(x, 0.055f, z) *
               Mat4::rotationY(i * 0.6f) *
               Mat4::scale(0.95f, 0.11f, 0.72f));
  }

  // Low fence segments flanking the path near the torii.
  for (float side : {-1.0f, 1.0f}) {
    for (int i = 0; i < 5; i++) {
      float z = 6.4f - i * 1.15f;
      appendMesh(scene, makeBox(fence),
                 Mat4::translation(side * 1.85f, 0.42f, z) *
                 Mat4::scale(0.13f, 0.84f, 0.13f));
    }
    for (float railY : {0.62f, 0.34f}) {
      appendMesh(scene, makeBox(fence),
                 Mat4::translation(side * 1.85f, railY, 4.1f) *
                 Mat4::scale(0.09f, 0.11f, 4.9f));
    }
  }
}

static std::vector<Triangle> buildScene(float time, std::vector<PointLight>& lights) {
  std::vector<Triangle> scene;
  lights.clear();
  addGround(scene);

  // Distant mountains.
  Material mountain = mat(0x6b7fa8, 0.04f, TextureKind::Noise, 0.22f);
  mountain.castShadow = false;
  mountain.receiveShadow = false;
  Material snow = mat(0xe8f2ff, 0.18f);
  snow.castShadow = false;
  snow.receiveShadow = false;
  const std::array<std::array<float, 3>, 5> mountains = {{
    {-21, -27, 11}, {-8, -32, 14}, {8, -31, 12}, {21, -26, 10}, {28, -14, 9}
  }};
  for (size_t mi = 0; mi < mountains.size(); mi++) {
    auto m = mountains[mi];
    for (int peak = -1; peak <= 1; peak++) {
      float px = m[0] + peak * m[2] * 0.42f;
      float ph = m[2] * (peak == 0 ? 0.78f : 0.55f);
      float pw = m[2] * (peak == 0 ? 1.0f : 0.72f);
      appendMesh(scene, makeCone(mountain, 8),
                 Mat4::translation(px, ph * 0.5f - 0.6f, m[1] + peak * 1.5f) *
                 Mat4::rotationY(mi * 0.7f + peak * 0.4f) *
                 Mat4::scale(pw, ph, pw * 0.8f));
      if (peak == 0) {
        appendMesh(scene, makeCone(snow, 8),
                   Mat4::translation(px, ph * 0.86f - 0.6f, m[1]) *
                   Mat4::rotationY(mi * 0.7f) *
                   Mat4::scale(pw * 0.3f, ph * 0.3f, pw * 0.24f));
      }
    }
  }

  // Torii gate.
  Material torii = mat(0xb83a2e, 0.16f, TextureKind::Planks, 2.0f);
  for (float x : {-2.25f, 2.25f}) {
    appendMesh(scene, makeCylinder(torii, 18),
               Mat4::translation(x, 2.25f, -3.9f) *
               Mat4::scale(0.52f, 4.5f, 0.52f));
  }
  appendMesh(scene, makeBox(torii),
             Mat4::translation(0, 4.72f, -3.9f) * Mat4::scale(6.6f, 0.48f, 0.72f));
  appendMesh(scene, makeBox(torii),
             Mat4::translation(0, 3.82f, -3.9f) * Mat4::scale(5.5f, 0.34f, 0.55f));
  appendMesh(scene, makeBox(torii),
             Mat4::translation(0, 4.25f, -3.9f) * Mat4::scale(0.38f, 0.85f, 0.45f));

  // Small house with stone walls and a prism roof.
  Material wall = mat(0xe8d7b8, 0.05f, TextureKind::Stone, 4.0f);
  Material roof = mat(0x2e5a6e, 0.14f, TextureKind::Tiles, 3.0f);
  Material wood = mat(0x6b3d22, 0.06f, TextureKind::Planks, 3.0f);
  Material window = mat(0xffd76a, 0.3f);
  window.castShadow = false;
  window.emissive = hexColor(0xff9f2e) * 0.9f;
  Mat4 house = Mat4::translation(-5.7f, 0, -1.4f) * Mat4::rotationY(0.38f);
  appendMesh(scene, makeBox(wall), house * Mat4::translation(0, 1.05f, 0) *
             Mat4::scale(3.2f, 2.1f, 2.6f));
  appendMesh(scene, makePrismRoof(roof), house * Mat4::translation(0, 2.72f, 0) *
             Mat4::scale(3.75f, 1.35f, 3.05f));
  appendMesh(scene, makeBox(wood), house * Mat4::translation(0, 0.78f, 1.33f) *
             Mat4::scale(0.72f, 1.55f, 0.10f));
  appendMesh(scene, makeBox(window), house * Mat4::translation(-0.95f, 1.28f, 1.34f) *
             Mat4::scale(0.62f, 0.58f, 0.08f));
  appendMesh(scene, makeBox(window), house * Mat4::translation(0.95f, 1.28f, 1.34f) *
             Mat4::scale(0.62f, 0.58f, 0.08f));
  lights.push_back(PointLight{{-4.7f, 1.5f, 0.2f}, hexColor(0xffb84d), 0.8f, 5.0f});

  // Trees and rocks.
  addTree(scene, {-7.8f, 0, 3.7f}, 1.05f);
  addTree(scene, {-6.4f, 0, -5.8f}, 0.9f);
  addTree(scene, {6.8f, 0, -2.8f}, 1.12f);
  addTree(scene, {8.2f, 0, 3.4f}, 0.92f);
  addTree(scene, {4.9f, 0, -7.2f}, 0.82f);
  addTree(scene, {-3.9f, 0, 7.0f}, 0.78f);
  Material rock = mat(0x7f8b91, 0.08f, TextureKind::Stone, 3.0f);
  appendMesh(scene, makeSphere(rock, 9, 13),
             Mat4::translation(4.4f, 0.25f, 4.9f) * Mat4::scale(1.35f, 0.75f, 1.0f));
  appendMesh(scene, makeSphere(rock, 9, 13),
             Mat4::translation(-4.8f, 0.18f, 5.4f) * Mat4::scale(1.0f, 0.58f, 0.85f));

  // Lanterns along the path.
  addLantern(scene, lights, {-1.65f, 0, 5.9f}, time, 0);
  addLantern(scene, lights, {1.65f, 0, 3.9f}, time, 1);
  addLantern(scene, lights, {-1.55f, 0, 0.8f}, time, 2);
  addLantern(scene, lights, {1.55f, 0, -1.6f}, time, 3);

  addVegetation(scene);
  addDog(scene, time);
  return scene;
}

static std::vector<Vec3> fireflies(float time) {
  std::vector<Vec3> points;
  for (int i = 0; i < 90; i++) {
    float seed = i * 12.9898f;
    float radius = 2.0f + std::fmod(seed * 0.37f, 8.5f);
    float angle = seed + time * (0.08f + std::fmod(seed, 0.12f));
    points.push_back({
      std::cos(angle) * radius,
      0.65f + std::fmod(seed * 1.71f, 3.4f) + std::sin(time * 1.7f + i) * 0.18f,
      std::sin(angle) * radius,
    });
  }
  return points;
}

int main(int argc, char** argv) {
  int width = argc > 1 ? std::stoi(argv[1]) : 960;
  int height = argc > 2 ? std::stoi(argv[2]) : 540;
  int frames = argc > 3 ? std::stoi(argv[3]) : 72;
  fs::path outputDir = argc > 4 ? argv[4] : "frames";
  fs::create_directories(outputDir);

  double totalRenderMs = 0;
  size_t totalTriangles = 0;
  size_t totalPixels = 0;

  for (int frame = 0; frame < frames; frame++) {
    float time = frame / 24.0f;
    auto start = std::chrono::steady_clock::now();

    FrameBuffer fb(width, height);
    fb.clearSky(time);
    Renderer renderer(fb);
    float angle = -0.52f + time * 0.15f;
    Vec3 eye{std::sin(angle) * 13.9f, 5.7f + std::sin(time * 0.45f) * 0.45f,
             std::cos(angle) * 13.9f};
    renderer.camera.lookAt(eye, {0, 1.25f, -0.4f});
    std::vector<PointLight> lights;
    std::vector<Triangle> scene = buildScene(time, lights);
    renderer.lights = lights;
    renderer.drawScene(scene);
    renderer.drawParticles(fireflies(time), time);
    postProcess(fb);

    auto end = std::chrono::steady_clock::now();
    totalRenderMs += std::chrono::duration<double, std::milli>(end - start).count();
    totalTriangles += renderer.trianglesDrawn;
    totalPixels += renderer.pixelsShaded;

    char filename[64];
    std::snprintf(filename, sizeof(filename), "frame-%04d.png", frame);
    if (!writePng(outputDir / filename, fb)) {
      std::cerr << "Failed to write " << filename << '\n';
      return 1;
    }
    if (frame == frames / 2) {
      if (!writePng(outputDir.parent_path() / "preview.png", fb)) {
        std::cerr << "Failed to write preview.png\n";
        return 1;
      }
    }
  }

  std::cout << "Rendered " << frames << " frames at " << width << 'x' << height << '\n';
  std::cout << "Average CPU render+post: " << (totalRenderMs / frames) << " ms/frame\n";
  std::cout << "Approx FPS: " << (1000.0 / (totalRenderMs / frames)) << '\n';
  std::cout << "Average triangles drawn: " << (totalTriangles / frames) << '\n';
  std::cout << "Average shaded pixels: " << (totalPixels / frames) << '\n';
  return 0;
}
