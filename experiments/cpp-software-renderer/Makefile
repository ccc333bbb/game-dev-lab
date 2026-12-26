CXX ?= g++
CXXFLAGS ?= -O3 -std=c++17 -Wall -Wextra -pedantic

all: renderer

renderer: main.cpp
	$(CXX) $(CXXFLAGS) main.cpp -o renderer

run: renderer
	./renderer 960 540 72 frames

video: run
	ffmpeg -y -framerate 24 -i frames/frame-%04d.png -c:v libx264 -pix_fmt yuv420p -movflags +faststart preview.mp4

clean:
	rm -f renderer preview.png preview.mp4
	rm -rf frames
