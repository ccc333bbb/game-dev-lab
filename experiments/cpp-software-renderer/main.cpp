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
#include <functional>
#include <iostream>
#include <limits>
#include <map>
#include <memory>
#include <string>
#include <vector>

namespace fs = std::filesystem;

// stb_image (public domain) is used only to decode embedded PNG/JPEG
// textures from glTF files; all rendering remains hand-written below.
#define STB_IMAGE_IMPLEMENTATION
#include "stb_image.h"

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
  Color operator-(const Color& o) const { return {r - o.r, g - o.g, b - o.b}; }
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

struct TextureImage {
  int width = 0, height = 0;
  std::vector<std::array<float, 4>> pixels;
  bool clampWrap = false;

  std::array<float, 4> sample(float u, float v) const {
    if (width == 0 || height == 0) return {1, 1, 1, 1};
    auto wrap = [&](float t) {
      if (clampWrap) return clampf(t, 0.0f, 1.0f);
      return t - std::floor(t);
    };
    float x = wrap(u) * width - 0.5f;
    float y = wrap(v) * height - 0.5f;
    int x0 = int(std::floor(x)), y0 = int(std::floor(y));
    float fx = x - x0, fy = y - y0;
    auto texel = [&](int tx, int ty) {
      if (clampWrap) {
        tx = std::max(0, std::min(width - 1, tx));
        ty = std::max(0, std::min(height - 1, ty));
      } else {
        tx = ((tx % width) + width) % width;
        ty = ((ty % height) + height) % height;
      }
      return pixels[ty * width + tx];
    };
    auto a = texel(x0, y0), b = texel(x0 + 1, y0);
    auto c = texel(x0, y0 + 1), d = texel(x0 + 1, y0 + 1);
    std::array<float, 4> out;
    for (int i = 0; i < 4; i++) {
      out[i] = lerpf(lerpf(a[i], b[i], fx), lerpf(c[i], d[i], fx), fy);
    }
    return out;
  }
};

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
  // glTF PBR (metallic-roughness workflow).
  bool pbr = false;
  bool doubleSided = true;
  float metallic = 0.0f;
  float roughness = 0.85f;
  float normalScale = 1.0f;
  float occlusionStrength = 1.0f;
  const TextureImage* baseColorTex = nullptr;
  const TextureImage* normalTex = nullptr;
  const TextureImage* metalRoughTex = nullptr;
  const TextureImage* occlusionTex = nullptr;
  const TextureImage* emissiveTex = nullptr;
};

struct Vertex {
  Vec3 pos;
  Vec3 normal{0, 1, 0};
  Color color{1, 1, 1};
  Vec2 uv;
  Vec3 tangent{1, 0, 0};
  float tangentSign = 1.0f;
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
      v.tangent = transformDirection(model, v.tangent);
    }
    scene.push_back(tri);
  }
}


// ---------------------------------------------------------------------------
// Minimal glTF 2.0 binary (.glb) loader, written for this experiment.
// Supports: scenes/nodes (TRS + matrix), meshes (POSITION/NORMAL/TANGENT/
// TEXCOORD_0/COLOR_0, indexed or not), metallic-roughness PBR materials,
// embedded PNG/JPEG textures via stb_image. No animation/skinning yet.
// ---------------------------------------------------------------------------

struct Json {
  enum Type { Null, Bool, Num, Str, Arr, Obj } type = Null;
  bool boolean = false;
  double number = 0;
  std::string str;
  std::vector<Json> arr;
  std::map<std::string, Json> obj;

  const Json* find(const std::string& key) const {
    if (type != Obj) return nullptr;
    auto it = obj.find(key);
    return it == obj.end() ? nullptr : &it->second;
  }
  double num(double fallback = 0) const {
    return type == Num ? number : fallback;
  }
  int integer(int fallback = 0) const {
    return type == Num ? int(number) : fallback;
  }
  bool booleanOr(bool fallback) const {
    return type == Bool ? boolean : fallback;
  }
};

struct JsonParser {
  const char* p;
  const char* end;
  explicit JsonParser(const std::string& text)
      : p(text.data()), end(text.data() + text.size()) {}

  void skipWs() {
    while (p < end && (*p == ' ' || *p == '\n' || *p == '\r' || *p == '\t')) p++;
  }
  bool consume(char c) {
    skipWs();
    if (p < end && *p == c) { p++; return true; }
    return false;
  }
  Json parseValue() {
    skipWs();
    Json out;
    if (p >= end) return out;
    if (*p == '{') {
      p++;
      out.type = Json::Obj;
      if (consume('}')) return out;
      while (true) {
        Json key = parseValue();
        consume(':');
        out.obj[key.str] = parseValue();
        if (consume('}')) break;
        consume(',');
      }
      return out;
    }
    if (*p == '[') {
      p++;
      out.type = Json::Arr;
      if (consume(']')) return out;
      while (true) {
        out.arr.push_back(parseValue());
        if (consume(']')) break;
        consume(',');
      }
      return out;
    }
    if (*p == '"') {
      p++;
      out.type = Json::Str;
      while (p < end && *p != '"') {
        if (*p == '\\' && p + 1 < end) {
          p++;
          switch (*p) {
            case 'n': out.str += '\n'; break;
            case 't': out.str += '\t'; break;
            case 'r': out.str += '\r'; break;
            case 'u': {
              // Minimal \uXXXX handling (BMP, no surrogate pairing).
              unsigned code = 0;
              for (int i = 0; i < 4 && p + 1 < end; i++) {
                p++;
                code <<= 4;
                if (*p >= '0' && *p <= '9') code += *p - '0';
                else if (*p >= 'a' && *p <= 'f') code += *p - 'a' + 10;
                else if (*p >= 'A' && *p <= 'F') code += *p - 'A' + 10;
              }
              if (code < 0x80) {
                out.str += char(code);
              } else if (code < 0x800) {
                out.str += char(0xc0 | (code >> 6));
                out.str += char(0x80 | (code & 0x3f));
              } else {
                out.str += char(0xe0 | (code >> 12));
                out.str += char(0x80 | ((code >> 6) & 0x3f));
                out.str += char(0x80 | (code & 0x3f));
              }
              break;
            }
            default: out.str += *p; break;
          }
          p++;
        } else {
          out.str += *p++;
        }
      }
      if (p < end) p++; // closing quote
      return out;
    }
    if (std::strncmp(p, "true", 4) == 0) {
      p += 4; out.type = Json::Bool; out.boolean = true; return out;
    }
    if (std::strncmp(p, "false", 5) == 0) {
      p += 5; out.type = Json::Bool; out.boolean = false; return out;
    }
    if (std::strncmp(p, "null", 4) == 0) {
      p += 4; return out;
    }
    char* next = nullptr;
    out.type = Json::Num;
    out.number = std::strtod(p, &next);
    p = next ? next : end;
    return out;
  }
};

struct GltfModel {
  std::vector<Triangle> triangles;
  Vec3 boundsMin{0, 0, 0};
  Vec3 boundsMax{0, 0, 0};
  bool ok = false;
};

static Mat4 quaternionMatrix(float x, float y, float z, float w) {
  Mat4 r = Mat4::identity();
  r.m[0][0] = 1 - 2 * (y * y + z * z);
  r.m[0][1] = 2 * (x * y - z * w);
  r.m[0][2] = 2 * (x * z + y * w);
  r.m[1][0] = 2 * (x * y + z * w);
  r.m[1][1] = 1 - 2 * (x * x + z * z);
  r.m[1][2] = 2 * (y * z - x * w);
  r.m[2][0] = 2 * (x * z - y * w);
  r.m[2][1] = 2 * (y * z + x * w);
  r.m[2][2] = 1 - 2 * (x * x + y * y);
  return r;
}

static GltfModel loadGlb(const fs::path& path) {
  GltfModel model;
  std::ifstream in(path, std::ios::binary);
  if (!in) {
    std::cerr << "glTF: cannot open " << path << '\n';
    return model;
  }
  std::vector<uint8_t> data((std::istreambuf_iterator<char>(in)),
                            std::istreambuf_iterator<char>());
  auto readU32 = [&](size_t offset) {
    uint32_t v;
    std::memcpy(&v, data.data() + offset, 4);
    return v;
  };
  if (data.size() < 20 || readU32(0) != 0x46546c67u) { // "glTF"
    std::cerr << "glTF: not a GLB file: " << path << '\n';
    return model;
  }
  std::string jsonText;
  std::vector<uint8_t> bin;
  size_t offset = 12;
  while (offset + 8 <= data.size()) {
    uint32_t chunkLen = readU32(offset);
    uint32_t chunkType = readU32(offset + 4);
    offset += 8;
    if (offset + chunkLen > data.size()) break;
    if (chunkType == 0x4e4f534au) { // JSON
      jsonText.assign(reinterpret_cast<char*>(data.data() + offset), chunkLen);
    } else if (chunkType == 0x004e4942u) { // BIN
      bin.assign(data.begin() + offset, data.begin() + offset + chunkLen);
    }
    offset += chunkLen;
  }
  JsonParser parser(jsonText);
  Json root = parser.parseValue();

  auto arrayAt = [&](const char* key) -> const std::vector<Json>* {
    const Json* j = root.find(key);
    return (j && j->type == Json::Arr) ? &j->arr : nullptr;
  };
  const auto* bufferViews = arrayAt("bufferViews");
  const auto* accessors = arrayAt("accessors");
  const auto* meshes = arrayAt("meshes");
  const auto* nodes = arrayAt("nodes");
  const auto* materialsJson = arrayAt("materials");
  const auto* texturesJson = arrayAt("textures");
  const auto* imagesJson = arrayAt("images");
  const auto* samplersJson = arrayAt("samplers");
  if (!bufferViews || !accessors || !meshes || !nodes) {
    std::cerr << "glTF: missing required arrays in " << path << '\n';
    return model;
  }

  // --- Textures -------------------------------------------------------------
  static std::map<std::pair<std::string, int>, std::shared_ptr<TextureImage>>
      textureOwners;
  auto loadTexture = [&](int textureIndex, bool srgb) -> const TextureImage* {
    if (!texturesJson || textureIndex < 0 ||
        textureIndex >= int(texturesJson->size())) return nullptr;
    auto key = std::make_pair(path.string() + (srgb ? ":srgb" : ":linear"),
                              textureIndex);
    auto cached = textureOwners.find(key);
    if (cached != textureOwners.end()) return cached->second.get();
    const Json& tex = (*texturesJson)[textureIndex];
    const Json* source = tex.find("source");
    if (!source || !imagesJson) return nullptr;
    int imageIndex = source->integer(-1);
    if (imageIndex < 0 || imageIndex >= int(imagesJson->size())) return nullptr;
    const Json& image = (*imagesJson)[imageIndex];
    const Json* bv = image.find("bufferView");
    if (!bv) return nullptr; // external URI images are not supported
    const Json& view = (*bufferViews)[bv->integer(0)];
    size_t byteOffset = size_t(view.find("byteOffset") ? view.find("byteOffset")->num() : 0);
    size_t byteLength = size_t(view.find("byteLength") ? view.find("byteLength")->num() : 0);
    if (byteOffset + byteLength > bin.size()) return nullptr;
    int w = 0, h = 0, channels = 0;
    unsigned char* pixels = stbi_load_from_memory(
        bin.data() + byteOffset, int(byteLength), &w, &h, &channels, 4);
    if (!pixels) return nullptr;
    auto texture = std::make_shared<TextureImage>();
    texture->width = w;
    texture->height = h;
    texture->pixels.resize(size_t(w) * h);
    for (int i = 0; i < w * h; i++) {
      for (int c = 0; c < 4; c++) {
        float v = pixels[i * 4 + c] / 255.0f;
        if (srgb && c < 3) v = srgbToLinear(v);
        texture->pixels[i][c] = v;
      }
    }
    stbi_image_free(pixels);
    if (samplersJson) {
      const Json* sampler = tex.find("sampler");
      if (sampler && sampler->integer(-1) >= 0 &&
          sampler->integer() < int(samplersJson->size())) {
        const Json& s = (*samplersJson)[sampler->integer()];
        const Json* wrapS = s.find("wrapS");
        if (wrapS && wrapS->integer() == 33071) texture->clampWrap = true;
      }
    }
    textureOwners[key] = texture;
    return texture.get();
  };

  // --- Materials ------------------------------------------------------------
  std::vector<Material> materials;
  if (materialsJson) {
    for (const Json& mj : *materialsJson) {
      Material material;
      material.pbr = true;
      material.doubleSided =
          mj.find("doubleSided") ? mj.find("doubleSided")->booleanOr(false) : false;
      const Json* pbr = mj.find("pbrMetallicRoughness");
      if (pbr) {
        if (const Json* factor = pbr->find("baseColorFactor")) {
          if (factor->type == Json::Arr && factor->arr.size() >= 3) {
            material.albedo = {float(factor->arr[0].num()),
                               float(factor->arr[1].num()),
                               float(factor->arr[2].num())};
            if (factor->arr.size() >= 4) material.alpha = float(factor->arr[3].num());
          }
        }
        material.metallic = float(pbr->find("metallicFactor")
                                      ? pbr->find("metallicFactor")->num(1)
                                      : 1);
        material.roughness = float(pbr->find("roughnessFactor")
                                       ? pbr->find("roughnessFactor")->num(1)
                                       : 1);
        if (const Json* t = pbr->find("baseColorTexture")) {
          material.baseColorTex = loadTexture(t->find("index")->integer(), true);
        }
        if (const Json* t = pbr->find("metallicRoughnessTexture")) {
          material.metalRoughTex = loadTexture(t->find("index")->integer(), false);
        }
      }
      if (const Json* t = mj.find("normalTexture")) {
        material.normalTex = loadTexture(t->find("index")->integer(), false);
        if (const Json* scale = t->find("scale")) {
          material.normalScale = float(scale->num(1));
        }
      }
      if (const Json* t = mj.find("occlusionTexture")) {
        material.occlusionTex = loadTexture(t->find("index")->integer(), false);
        if (const Json* strength = t->find("strength")) {
          material.occlusionStrength = float(strength->num(1));
        }
      }
      if (const Json* emissive = mj.find("emissiveFactor")) {
        if (emissive->type == Json::Arr && emissive->arr.size() >= 3) {
          material.emissive = {float(emissive->arr[0].num()),
                               float(emissive->arr[1].num()),
                               float(emissive->arr[2].num())};
        }
      }
      if (const Json* t = mj.find("emissiveTexture")) {
        material.emissiveTex = loadTexture(t->find("index")->integer(), true);
        if (material.emissive.r == 0 && material.emissive.g == 0 &&
            material.emissive.b == 0) {
          material.emissive = {1, 1, 1};
        }
      }
      if (const Json* mode = mj.find("alphaMode")) {
        if (mode->str == "BLEND" && material.alpha >= 0.999f) {
          material.alpha = 0.85f;
        }
      }
      materials.push_back(material);
    }
  }
  if (materials.empty()) {
    Material fallback;
    fallback.pbr = true;
    materials.push_back(fallback);
  }

  // --- Accessors ------------------------------------------------------------
  auto componentSize = [](int componentType) {
    switch (componentType) {
      case 5120: case 5121: return 1;
      case 5122: case 5123: return 2;
      case 5125: case 5126: return 4;
      default: return 0;
    }
  };
  auto componentCount = [](const std::string& type) {
    if (type == "SCALAR") return 1;
    if (type == "VEC2") return 2;
    if (type == "VEC3") return 3;
    if (type == "VEC4") return 4;
    return 0;
  };
  // Reads an accessor into floats (normalized integers are dequantized).
  auto readAccessor = [&](int accessorIndex, std::vector<float>& out,
                          int& components) {
    out.clear();
    components = 0;
    if (accessorIndex < 0 || accessorIndex >= int(accessors->size())) return;
    const Json& accessor = (*accessors)[accessorIndex];
    int componentType = accessor.find("componentType")->integer();
    std::string type = accessor.find("type")->str;
    int count = accessor.find("count")->integer();
    bool normalized = accessor.find("normalized") &&
                      accessor.find("normalized")->booleanOr(false);
    components = componentCount(type);
    int viewIndex = accessor.find("bufferView")
                        ? accessor.find("bufferView")->integer(-1)
                        : -1;
    if (viewIndex < 0) {
      out.assign(size_t(count) * components, 0.0f);
      return;
    }
    const Json& view = (*bufferViews)[viewIndex];
    size_t viewOffset = size_t(view.find("byteOffset") ? view.find("byteOffset")->num() : 0);
    size_t accessorOffset = size_t(accessor.find("byteOffset")
                                       ? accessor.find("byteOffset")->num()
                                       : 0);
    int elemSize = componentSize(componentType) * components;
    size_t stride = view.find("byteStride")
                        ? size_t(view.find("byteStride")->num())
                        : size_t(elemSize);
    out.resize(size_t(count) * components);
    for (int i = 0; i < count; i++) {
      size_t base = viewOffset + accessorOffset + i * stride;
      for (int c = 0; c < components; c++) {
        size_t at = base + c * componentSize(componentType);
        float value = 0;
        if (at + componentSize(componentType) <= bin.size()) {
          switch (componentType) {
            case 5126: std::memcpy(&value, bin.data() + at, 4); break;
            case 5125: { uint32_t v; std::memcpy(&v, bin.data() + at, 4); value = float(v); break; }
            case 5123: { uint16_t v; std::memcpy(&v, bin.data() + at, 2); value = normalized ? v / 65535.0f : float(v); break; }
            case 5122: { int16_t v; std::memcpy(&v, bin.data() + at, 2); value = normalized ? std::max(-1.0f, v / 32767.0f) : float(v); break; }
            case 5121: { uint8_t v = bin[at]; value = normalized ? v / 255.0f : float(v); break; }
            case 5120: { int8_t v = int8_t(bin[at]); value = normalized ? std::max(-1.0f, v / 127.0f) : float(v); break; }
            default: break;
          }
        }
        out[size_t(i) * components + c] = value;
      }
    }
  };

  // --- Nodes ----------------------------------------------------------------
  std::function<void(int, const Mat4&)> visitNode =
      [&](int nodeIndex, const Mat4& parent) {
        if (nodeIndex < 0 || nodeIndex >= int(nodes->size())) return;
        const Json& node = (*nodes)[nodeIndex];
        Mat4 local = Mat4::identity();
        if (const Json* matrix = node.find("matrix")) {
          if (matrix->type == Json::Arr && matrix->arr.size() == 16) {
            for (int col = 0; col < 4; col++) {
              for (int row = 0; row < 4; row++) {
                local.m[row][col] = float(matrix->arr[col * 4 + row].num());
              }
            }
          }
        } else {
          Vec3 t{0, 0, 0}, scale{1, 1, 1};
          float qx = 0, qy = 0, qz = 0, qw = 1;
          if (const Json* tr = node.find("translation")) {
            t = {float(tr->arr[0].num()), float(tr->arr[1].num()),
                 float(tr->arr[2].num())};
          }
          if (const Json* sc = node.find("scale")) {
            scale = {float(sc->arr[0].num()), float(sc->arr[1].num()),
                     float(sc->arr[2].num())};
          }
          if (const Json* rot = node.find("rotation")) {
            qx = float(rot->arr[0].num()); qy = float(rot->arr[1].num());
            qz = float(rot->arr[2].num()); qw = float(rot->arr[3].num());
          }
          local = Mat4::translation(t.x, t.y, t.z) *
                  quaternionMatrix(qx, qy, qz, qw) *
                  Mat4::scale(scale.x, scale.y, scale.z);
        }
        Mat4 world = parent * local;

        if (const Json* meshIndex = node.find("mesh")) {
          const Json& mesh = (*meshes)[meshIndex->integer()];
          const Json* primitives = mesh.find("primitives");
          if (primitives) {
            for (const Json& primitive : primitives->arr) {
              int mode = primitive.find("mode") ? primitive.find("mode")->integer(4) : 4;
              if (mode != 4) continue; // triangles only
              const Json* attributes = primitive.find("attributes");
              if (!attributes) continue;
              auto attribute = [&](const char* name, std::vector<float>& out,
                                   int& components) {
                const Json* a = attributes->find(name);
                if (a) readAccessor(a->integer(), out, components);
                else { out.clear(); components = 0; }
              };
              std::vector<float> positions, normals, uvs, colors, tangents;
              int pc = 0, nc = 0, uc = 0, cc = 0, tc = 0;
              attribute("POSITION", positions, pc);
              attribute("NORMAL", normals, nc);
              attribute("TEXCOORD_0", uvs, uc);
              attribute("COLOR_0", colors, cc);
              attribute("TANGENT", tangents, tc);
              int vertexCount = pc ? int(positions.size()) / pc : 0;
              std::vector<uint32_t> indices;
              if (const Json* indexAccessor = primitive.find("indices")) {
                std::vector<float> raw;
                int ic = 0;
                readAccessor(indexAccessor->integer(), raw, ic);
                indices.reserve(raw.size());
                for (float v : raw) indices.push_back(uint32_t(v));
              } else {
                for (int i = 0; i < vertexCount; i++) indices.push_back(i);
              }
              int materialIndex = primitive.find("material")
                                      ? primitive.find("material")->integer(0)
                                      : 0;
              Material material = materials[std::min(
                  materialIndex, int(materials.size()) - 1)];

              std::vector<Vertex> vertices(vertexCount);
              for (int i = 0; i < vertexCount; i++) {
                Vertex v;
                v.pos = {positions[i * 3], positions[i * 3 + 1],
                         positions[i * 3 + 2]};
                if (nc == 3) {
                  v.normal = {normals[i * 3], normals[i * 3 + 1],
                              normals[i * 3 + 2]};
                }
                if (uc == 2) v.uv = {uvs[i * 2], uvs[i * 2 + 1]};
                if (cc >= 3) {
                  v.color = {colors[i * cc], colors[i * cc + 1],
                             colors[i * cc + 2]};
                }
                if (tc == 4) {
                  v.tangent = {tangents[i * 4], tangents[i * 4 + 1],
                               tangents[i * 4 + 2]};
                  v.tangentSign = tangents[i * 4 + 3];
                }
                v.pos = transformPoint(world, v.pos);
                v.normal = transformDirection(world, v.normal);
                if (tc == 4) v.tangent = transformDirection(world, v.tangent);
                vertices[i] = v;
              }

              // Generate tangents when the asset does not provide them
              // (needed for normal mapping).
              if (tc != 4 && uc == 2) {
                std::vector<Vec3> tanAccum(vertexCount, Vec3{0, 0, 0});
                std::vector<Vec3> bitanAccum(vertexCount, Vec3{0, 0, 0});
                for (size_t i = 0; i + 2 < indices.size(); i += 3) {
                  const Vertex& a = vertices[indices[i]];
                  const Vertex& b = vertices[indices[i + 1]];
                  const Vertex& c = vertices[indices[i + 2]];
                  Vec3 e1 = b.pos - a.pos, e2 = c.pos - a.pos;
                  float du1 = b.uv.x - a.uv.x, dv1 = b.uv.y - a.uv.y;
                  float du2 = c.uv.x - a.uv.x, dv2 = c.uv.y - a.uv.y;
                  float det = du1 * dv2 - du2 * dv1;
                  if (std::abs(det) < 1e-9f) continue;
                  float inv = 1.0f / det;
                  Vec3 tangent = (e1 * dv2 - e2 * dv1) * inv;
                  Vec3 bitangent = (e2 * du1 - e1 * du2) * inv;
                  for (int k = 0; k < 3; k++) {
                    tanAccum[indices[i + k]] += tangent;
                    bitanAccum[indices[i + k]] += bitangent;
                  }
                }
                for (int i = 0; i < vertexCount; i++) {
                  Vec3 n = normalize(vertices[i].normal);
                  Vec3 t = tanAccum[i] - n * dot(n, tanAccum[i]);
                  if (length(t) < 1e-6f) continue;
                  vertices[i].tangent = normalize(t);
                  float sign = dot(cross(n, vertices[i].tangent),
                                   bitanAccum[i]) < 0 ? -1.0f : 1.0f;
                  vertices[i].tangentSign = sign;
                }
              }

              for (size_t i = 0; i + 2 < indices.size(); i += 3) {
                Triangle tri;
                tri.v = {vertices[indices[i]], vertices[indices[i + 1]],
                         vertices[indices[i + 2]]};
                if (nc != 3) {
                  Vec3 n = faceNormal(tri.v[0].pos, tri.v[1].pos, tri.v[2].pos);
                  for (Vertex& v : tri.v) v.normal = n;
                }
                tri.material = material;
                model.triangles.push_back(tri);
              }
            }
          }
        }

        if (const Json* children = node.find("children")) {
          for (const Json& child : children->arr) {
            visitNode(child.integer(), world);
          }
        }
      };

  int sceneIndex = root.find("scene") ? root.find("scene")->integer(0) : 0;
  const auto* scenes = arrayAt("scenes");
  if (scenes && sceneIndex < int(scenes->size())) {
    if (const Json* roots = (*scenes)[sceneIndex].find("nodes")) {
      for (const Json& rootNode : roots->arr) {
        visitNode(rootNode.integer(), Mat4::identity());
      }
    }
  }

  if (!model.triangles.empty()) {
    model.boundsMin = model.triangles[0].v[0].pos;
    model.boundsMax = model.boundsMin;
    for (const Triangle& tri : model.triangles) {
      for (const Vertex& v : tri.v) {
        model.boundsMin.x = std::min(model.boundsMin.x, v.pos.x);
        model.boundsMin.y = std::min(model.boundsMin.y, v.pos.y);
        model.boundsMin.z = std::min(model.boundsMin.z, v.pos.z);
        model.boundsMax.x = std::max(model.boundsMax.x, v.pos.x);
        model.boundsMax.y = std::max(model.boundsMax.y, v.pos.y);
        model.boundsMax.z = std::max(model.boundsMax.z, v.pos.z);
      }
    }
    model.ok = true;
  }
  return model;
}

static const GltfModel& cachedGlb(const fs::path& path) {
  static std::map<std::string, GltfModel> cache;
  std::string key = path.string();
  auto it = cache.find(key);
  if (it == cache.end()) {
    it = cache.emplace(key, loadGlb(path)).first;
    if (it->second.ok) {
      std::cout << "Loaded " << path.filename() << ": "
                << it->second.triangles.size() << " triangles, bounds ("
                << it->second.boundsMin.x << ", " << it->second.boundsMin.y
                << ", " << it->second.boundsMin.z << ") .. ("
                << it->second.boundsMax.x << ", " << it->second.boundsMax.y
                << ", " << it->second.boundsMax.z << ")\n";
    }
  }
  return it->second;
}

static void appendModel(std::vector<Triangle>& scene, const GltfModel& model,
                        const Mat4& transform) {
  for (Triangle tri : model.triangles) {
    for (Vertex& v : tri.v) {
      v.pos = transformPoint(transform, v.pos);
      v.normal = transformDirection(transform, v.normal);
      v.tangent = transformDirection(transform, v.tangent);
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
  Vec3 tangent{1, 0, 0};
  float tangentSign = 1.0f;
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
    auto shadowStart = std::chrono::steady_clock::now();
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
    shadowMs += std::chrono::duration<double, std::milli>(
                    std::chrono::steady_clock::now() - shadowStart)
                    .count();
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
  double shadowMs = 0;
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
    out.tangent = v.tangent;
    out.tangentSign = v.tangentSign;
    return true;
  }

  Color shadePbr(const Triangle& tri, const Vec3& world, const Vec3& normal,
                 const Vec3& tangent, float tangentSign,
                 const Color& vertexColor, Vec2 uv, float depth) const {
    const Material& m = tri.material;
    Color base = m.albedo * vertexColor;
    if (m.baseColorTex) {
      auto texel = m.baseColorTex->sample(uv.x, uv.y);
      base = base * Color{texel[0], texel[1], texel[2]};
    }
    float roughness = clampf(m.roughness, 0.04f, 1.0f);
    float metallic = clampf(m.metallic, 0.0f, 1.0f);
    float occlusion = 1.0f;
    if (m.metalRoughTex) {
      auto texel = m.metalRoughTex->sample(uv.x, uv.y);
      roughness = clampf(roughness * texel[1], 0.04f, 1.0f);
      metallic = clampf(metallic * texel[2], 0.0f, 1.0f);
      occlusion = texel[0]; // ORM packing: R = occlusion
    }
    if (m.occlusionTex) {
      occlusion = m.occlusionTex->sample(uv.x, uv.y)[0];
    }
    occlusion = lerpf(1.0f, occlusion, m.occlusionStrength);

    Vec3 n = normalize(normal);
    if (m.normalTex) {
      auto texel = m.normalTex->sample(uv.x, uv.y);
      Vec3 tangentNormal{texel[0] * 2 - 1, texel[1] * 2 - 1, texel[2] * 2 - 1};
      tangentNormal.x *= m.normalScale;
      tangentNormal.y *= m.normalScale;
      Vec3 t = normalize(tangent - n * dot(n, tangent));
      Vec3 b = cross(n, t) * tangentSign;
      n = normalize(t * tangentNormal.x + b * tangentNormal.y +
                    n * tangentNormal.z);
    }
    Vec3 viewDir = normalize(camera.eye - world);
    float nDotV = std::max(dot(n, viewDir), 0.0f);
    Color f0 = mixColor(Color{0.04f, 0.04f, 0.04f}, base, metallic);

    auto ggx = [&](const Vec3& lightDir, const Color& radiance) {
      Vec3 halfDir = normalize(lightDir + viewDir);
      float nDotL = std::max(dot(n, lightDir), 0.0f);
      float nDotH = std::max(dot(n, halfDir), 0.0f);
      float vDotH = std::max(dot(viewDir, halfDir), 0.0f);
      if (nDotL <= 0) return Color{0, 0, 0};
      float alpha = roughness * roughness;
      float alpha2 = alpha * alpha;
      float denom = nDotH * nDotH * (alpha2 - 1.0f) + 1.0f;
      float distribution = alpha2 / (3.14159265f * denom * denom);
      float k = (roughness + 1.0f) * (roughness + 1.0f) / 8.0f;
      auto geometry = [&](float nDotX) {
        return nDotX / (nDotX * (1.0f - k) + k);
      };
      float geometryTerm = geometry(nDotV) * geometry(nDotL);
      Color fresnel = f0 + (Color{1, 1, 1} - f0) *
                               std::pow(1.0f - vDotH, 5.0f);
      Color specular = fresnel * (distribution * geometryTerm /
                                  std::max(4.0f * nDotV * nDotL, 0.001f));
      Color diffuse = base * (Color{1, 1, 1} - fresnel) *
                      ((1.0f - metallic) / 3.14159265f);
      return (diffuse + specular) * radiance * nDotL;
    };

    float shadow = m.receiveShadow ? shadowFactor(world, n) : 1.0f;
    Color result = ggx(sunDirection, sunColor * (2.6f * shadow));

    for (const PointLight& light : lights) {
      Vec3 toLight = light.pos - world;
      float dist = length(toLight);
      if (dist > light.range) continue;
      Vec3 l = toLight / std::max(dist, 1e-5f);
      float attenuation =
          std::pow(clampf(1.0f - dist / light.range, 0.0f, 1.0f), 2.0f);
      result += ggx(l, light.color * (light.intensity * 2.2f * attenuation));
    }

    // Hemisphere image-based lighting approximation.
    float hemi = n.y * 0.5f + 0.5f;
    Color ambient = mixColor(groundAmbient, skyAmbient, hemi);
    result += base * ambient * ((1.0f - metallic) * 0.85f * occlusion);
    float envSpec = std::pow(1.0f - roughness, 2.0f) * 0.35f;
    result += skyAmbient * f0 * (envSpec * occlusion * 4.0f);

    if (std::abs(n.y) < 0.65f) {
      float contact = 0.72f + 0.28f * smoothstep(0.0f, 1.15f, world.y);
      result = result * contact;
    }

    Color emissive = m.emissive;
    if (m.emissiveTex) {
      auto texel = m.emissiveTex->sample(uv.x, uv.y);
      emissive = emissive * Color{texel[0], texel[1], texel[2]};
    }
    result += emissive;
    float fog = smoothstep(19.0f, 52.0f, depth) * 0.52f;
    return mixColor(result, fogColor, fog);
  }

  Color shade(const Triangle& tri, const Vec3& world, const Vec3& normal,
              const Vec3& tangent, float tangentSign,
              const Color& vertexColor, Vec2 uv, float depth) const {
    if (tri.material.pbr) {
      return shadePbr(tri, world, normal, tangent, tangentSign, vertexColor,
                      uv, depth);
    }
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

    if (!tri.material.doubleSided) {
      Vec3 faceN = cross(tri.v[1].pos - tri.v[0].pos,
                         tri.v[2].pos - tri.v[0].pos);
      if (dot(faceN, camera.eye - tri.v[0].pos) <= 0) return;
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
        Vec3 tangent = interpVec3(p[0].tangent, p[1].tangent, p[2].tangent);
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

        Color shaded = shade(tri, world, normal, tangent, p[0].tangentSign,
                             vertexColor, uv, depth);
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


static fs::path assetPath(const std::string& filename) {
  std::vector<fs::path> candidates = {
      fs::path("assets") / filename,
      fs::path("experiments/cpp-software-renderer/assets") / filename,
      fs::path("workspace/game-dev-lab/experiments/cpp-software-renderer/assets") /
          filename,
  };
  for (const fs::path& candidate : candidates) {
    if (fs::exists(candidate)) return candidate;
  }
  return candidates[0];
}

static void addGltfDog(std::vector<Triangle>& scene, float time) {
  const GltfModel& dog = cachedGlb(assetPath("golden-retriever.glb"));
  if (!dog.ok) {
    addDog(scene, time); // procedural fallback
    return;
  }
  float bob = std::abs(std::sin(time * 5.2f)) * 0.05f;
  float scale = 1.32f;
  float groundOffset = -dog.boundsMin.y * scale;
  Mat4 transform = Mat4::translation(-0.55f, groundOffset + bob, 4.35f) *
                   Mat4::rotationY(-0.49f + std::sin(time * 0.7f) * 0.12f) *
                   Mat4::scale(scale, scale, scale);
  appendModel(scene, dog, transform);

  // Keep the signature red scarf as a procedural ring around the neck.
  Material scarf = mat(0xd63c31, 0.12f);
  appendMesh(scene, makeCylinder(scarf, 20),
             Mat4::translation(-0.78f, 1.48f + bob, 5.0f) *
             Mat4::rotationY(-0.49f) * Mat4::rotationX(0.2f) *
             Mat4::scale(0.62f, 0.23f, 0.62f));
}

static void addGltfProps(std::vector<Triangle>& scene) {
  const GltfModel& avocado = cachedGlb(assetPath("avocado.glb"));
  if (avocado.ok) {
    // Avocado is authored at ~6 cm; scale up as a festival prop on the rock.
    appendModel(scene, avocado,
                Mat4::translation(2.7f, 0.12f, 5.7f) *
                Mat4::rotationY(0.7f) * Mat4::scale(14.0f, 14.0f, 14.0f));
  }
  const GltfModel& lantern = cachedGlb(assetPath("lantern.glb"));
  if (lantern.ok) {
    float scale = 0.14f;
    float groundOffset = -lantern.boundsMin.y * scale;
    appendModel(scene, lantern,
                Mat4::translation(3.1f, groundOffset, -2.6f) *
                Mat4::rotationY(-0.5f) *
                Mat4::scale(scale, scale, scale));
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
  addGltfProps(scene);
  addGltfDog(scene, time);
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

  // Preload glTF assets so first-frame decode is not in the frame timing.
  cachedGlb(assetPath("golden-retriever.glb"));
  cachedGlb(assetPath("avocado.glb"));
  cachedGlb(assetPath("lantern.glb"));

  double totalRenderMs = 0;
  double totalSkyMs = 0, totalBuildMs = 0, totalDrawMs = 0;
  double totalShadowMs = 0, totalPostMs = 0;
  size_t totalTriangles = 0;
  size_t totalPixels = 0;

  for (int frame = 0; frame < frames; frame++) {
    float time = frame / 24.0f;
    auto start = std::chrono::steady_clock::now();

    FrameBuffer fb(width, height);
    auto phaseStart = std::chrono::steady_clock::now();
    fb.clearSky(time);
    totalSkyMs += std::chrono::duration<double, std::milli>(
                      std::chrono::steady_clock::now() - phaseStart)
                      .count();
    phaseStart = std::chrono::steady_clock::now();
    Renderer renderer(fb);
    bool closeup = argc > 5 && std::string(argv[5]) == "closeup";
    if (closeup) {
      renderer.camera.lookAt({2.6f, 2.3f, 10.2f}, {-0.4f, 1.0f, 4.2f});
    } else {
      float angle = -0.52f + time * 0.15f;
      Vec3 eye{std::sin(angle) * 13.4f, 5.5f + std::sin(time * 0.45f) * 0.45f,
               std::cos(angle) * 13.4f};
      renderer.camera.lookAt(eye, {0, 1.25f, -0.4f});
    }
    std::vector<PointLight> lights;
    std::vector<Triangle> scene = buildScene(time, lights);
    totalBuildMs += std::chrono::duration<double, std::milli>(
                        std::chrono::steady_clock::now() - phaseStart)
                        .count();
    phaseStart = std::chrono::steady_clock::now();
    renderer.lights = lights;
    renderer.drawScene(scene);
    renderer.drawParticles(fireflies(time), time);
    totalDrawMs += std::chrono::duration<double, std::milli>(
                       std::chrono::steady_clock::now() - phaseStart)
                       .count();
    totalShadowMs += renderer.shadowMs;
    phaseStart = std::chrono::steady_clock::now();
    postProcess(fb);
    totalPostMs += std::chrono::duration<double, std::milli>(
                       std::chrono::steady_clock::now() - phaseStart)
                       .count();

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
  std::cout << "Phase ms/frame: sky " << (totalSkyMs / frames)
            << ", build " << (totalBuildMs / frames)
            << ", shadow " << (totalShadowMs / frames)
            << ", draw " << (totalDrawMs / frames)
            << ", post " << (totalPostMs / frames) << '\n';
  return 0;
}
