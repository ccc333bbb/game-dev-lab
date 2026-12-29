# 望雲村清晨（12 秒小片原型）
自寫程序化 C++ 渲染（wangyun-dawn.cpp，未複製 cpp-3d-styles 源碼；
風格參考 #473 水墨 / #570 大氣透視 / #300 燈籠光配方）。
金毛犬跑過石橋、燈籠逐盞亮起、右岸回望、太陽升起。
960x540 24fps 288 幀 + 程序化環境音（make-audio.py：溪流/鳥鳴/鈴/爪步）。

重渲：
g++ -O2 -std=c++17 -o wangyun-dawn wangyun-dawn.cpp
python3 make-audio.py
./wangyun-dawn 960 540 24 288 | ffmpeg -y -f rawvideo -pix_fmt rgb24 -s 960x540 -r 24 -i - -i wangyun-dawn.wav -c:v libx264 -pix_fmt yuv420p -crf 18 -c:a aac -shortest wangyun-dawn.mp4

粗糙點：狗為著色橢球拼裝（扁平角色，原型級）、橋拱暗影生硬、
未做獨立影音審查。分析見 framework/cases/cpp-3d-styles.md。
