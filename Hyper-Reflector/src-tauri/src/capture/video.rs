//! Turns a captured window into small NV12 frames. Cropping, scaling and colour conversion happen on
//! the graphics card in one step, so only the finished frame is copied to memory.

use windows::{
    core::{Interface, Result},
    Graphics::DirectX::Direct3D11::IDirect3DDevice,
    Win32::{
        Foundation::{HMODULE, RECT},
        Graphics::{
            Direct3D::D3D_DRIVER_TYPE_HARDWARE,
            Direct3D11::*,
            Dxgi::{Common::*, IDXGIDevice},
        },
        System::WinRT::Direct3D11::CreateDirect3D11DeviceFromDXGIDevice,
    },
};

const HEADER_BYTES: usize = 16;
/// BT.709 with video-range levels, as D3D11_VIDEO_PROCESSOR_COLOR_SPACE lays out its bits.
const OUTPUT_COLOR_SPACE: u32 = 0b01_0100;

pub fn pack_header(width: u32, height: u32, timestamp_us: u64) -> Vec<u8> {
    let mut bytes = Vec::with_capacity(HEADER_BYTES + (width * height * 3 / 2) as usize);
    bytes.extend(width.to_le_bytes());
    bytes.extend(height.to_le_bytes());
    bytes.extend(timestamp_us.to_le_bytes());
    bytes
}

pub struct Graphics {
    device: ID3D11Device,
    context: ID3D11DeviceContext,
    video_device: ID3D11VideoDevice,
    video_context: ID3D11VideoContext,
    pub capture_device: IDirect3DDevice,
    scaler: Option<Scaler>,
}

struct Scaler {
    input: (u32, u32),
    output: (u32, u32),
    enumerator: ID3D11VideoProcessorEnumerator,
    processor: ID3D11VideoProcessor,
    target: ID3D11Texture2D,
    target_view: ID3D11VideoProcessorOutputView,
    readable: ID3D11Texture2D,
}

fn output_size(area: &RECT, max_height: u32) -> (u32, u32) {
    let (width, height) = (
        (area.right - area.left) as u32,
        (area.bottom - area.top) as u32,
    );
    let out_height = height.min(max_height);
    let even = |value: u32| (value / 2 * 2).max(2);
    (
        even((width * out_height + height / 2) / height),
        even(out_height),
    )
}

impl Graphics {
    pub fn new() -> Result<Self> {
        let mut device = None;
        let mut context = None;
        unsafe {
            D3D11CreateDevice(
                None,
                D3D_DRIVER_TYPE_HARDWARE,
                HMODULE::default(),
                D3D11_CREATE_DEVICE_BGRA_SUPPORT | D3D11_CREATE_DEVICE_VIDEO_SUPPORT,
                None,
                D3D11_SDK_VERSION,
                Some(&mut device),
                None,
                Some(&mut context),
            )?;
            let device: ID3D11Device = device.unwrap();
            let context: ID3D11DeviceContext = context.unwrap();
            // Windows' capture uses the device from its own threads.
            let _ = context
                .cast::<ID3D11Multithread>()?
                .SetMultithreadProtected(true);
            Ok(Self {
                video_device: device.cast()?,
                video_context: context.cast()?,
                capture_device: CreateDirect3D11DeviceFromDXGIDevice(
                    &device.cast::<IDXGIDevice>()?,
                )?
                .cast()?,
                device,
                context,
                scaler: None,
            })
        }
    }

    fn create_texture(
        &self,
        size: (u32, u32),
        bind: u32,
        usage: D3D11_USAGE,
        cpu: u32,
    ) -> Result<ID3D11Texture2D> {
        let description = D3D11_TEXTURE2D_DESC {
            Width: size.0,
            Height: size.1,
            MipLevels: 1,
            ArraySize: 1,
            Format: DXGI_FORMAT_NV12,
            SampleDesc: DXGI_SAMPLE_DESC {
                Count: 1,
                Quality: 0,
            },
            Usage: usage,
            BindFlags: bind,
            CPUAccessFlags: cpu,
            MiscFlags: 0,
        };
        let mut texture = None;
        unsafe {
            self.device
                .CreateTexture2D(&description, None, Some(&mut texture))?
        };
        Ok(texture.unwrap())
    }

    fn create_scaler(&self, input: (u32, u32), output: (u32, u32)) -> Result<Scaler> {
        let rate = DXGI_RATIONAL {
            Numerator: 60,
            Denominator: 1,
        };
        let content = D3D11_VIDEO_PROCESSOR_CONTENT_DESC {
            InputFrameFormat: D3D11_VIDEO_FRAME_FORMAT_PROGRESSIVE,
            InputFrameRate: rate,
            InputWidth: input.0,
            InputHeight: input.1,
            OutputFrameRate: rate,
            OutputWidth: output.0,
            OutputHeight: output.1,
            Usage: D3D11_VIDEO_USAGE_OPTIMAL_SPEED,
        };
        let target = self.create_texture(
            output,
            D3D11_BIND_RENDER_TARGET.0 as u32,
            D3D11_USAGE_DEFAULT,
            0,
        )?;
        let readable = self.create_texture(
            output,
            0,
            D3D11_USAGE_STAGING,
            D3D11_CPU_ACCESS_READ.0 as u32,
        )?;
        unsafe {
            let enumerator = self.video_device.CreateVideoProcessorEnumerator(&content)?;
            let processor = self.video_device.CreateVideoProcessor(&enumerator, 0)?;
            let view = D3D11_VIDEO_PROCESSOR_OUTPUT_VIEW_DESC {
                ViewDimension: D3D11_VPOV_DIMENSION_TEXTURE2D,
                ..Default::default()
            };
            let mut target_view = None;
            self.video_device.CreateVideoProcessorOutputView(
                &target,
                &enumerator,
                &view,
                Some(&mut target_view),
            )?;
            self.video_context
                .VideoProcessorSetStreamAutoProcessingMode(&processor, 0, false);
            self.video_context.VideoProcessorSetOutputColorSpace(
                &processor,
                &D3D11_VIDEO_PROCESSOR_COLOR_SPACE {
                    _bitfield: OUTPUT_COLOR_SPACE,
                },
            );
            Ok(Scaler {
                input,
                output,
                enumerator,
                processor,
                target,
                target_view: target_view.unwrap(),
                readable,
            })
        }
    }

    /// Cuts `area` out of `picture` and returns it as a finished frame.
    pub fn read_frame(
        &mut self,
        picture: &ID3D11Texture2D,
        area: RECT,
        max_height: u32,
        timestamp_us: u64,
    ) -> Result<Vec<u8>> {
        let mut description = D3D11_TEXTURE2D_DESC::default();
        unsafe { picture.GetDesc(&mut description) };
        let input = (description.Width, description.Height);
        let output = output_size(&area, max_height);
        if !matches!(&self.scaler, Some(s) if s.input == input && s.output == output) {
            self.scaler = Some(self.create_scaler(input, output)?);
        }
        let scaler = self.scaler.as_ref().unwrap();

        unsafe {
            let view = D3D11_VIDEO_PROCESSOR_INPUT_VIEW_DESC {
                ViewDimension: D3D11_VPIV_DIMENSION_TEXTURE2D,
                ..Default::default()
            };
            let mut input_view = None;
            self.video_device.CreateVideoProcessorInputView(
                picture,
                &scaler.enumerator,
                &view,
                Some(&mut input_view),
            )?;
            self.video_context.VideoProcessorSetStreamSourceRect(
                &scaler.processor,
                0,
                true,
                Some(&area),
            );
            let mut stream = D3D11_VIDEO_PROCESSOR_STREAM {
                Enable: true.into(),
                pInputSurface: std::mem::ManuallyDrop::new(input_view),
                ..Default::default()
            };
            let result = self.video_context.VideoProcessorBlt(
                &scaler.processor,
                &scaler.target_view,
                0,
                std::slice::from_ref(&stream),
            );
            std::mem::ManuallyDrop::drop(&mut stream.pInputSurface);
            result?;

            self.context.CopyResource(&scaler.readable, &scaler.target);
            let mut mapped = D3D11_MAPPED_SUBRESOURCE::default();
            self.context
                .Map(&scaler.readable, 0, D3D11_MAP_READ, 0, Some(&mut mapped))?;
            let (width, height) = output;
            let mut bytes = pack_header(width, height, timestamp_us);
            // The colour rows follow straight after the brightness rows.
            for row in 0..(height + height / 2) as usize {
                let start = (mapped.pData as *const u8).add(row * mapped.RowPitch as usize);
                bytes.extend_from_slice(std::slice::from_raw_parts(start, width as usize));
            }
            self.context.Unmap(&scaler.readable, 0);
            Ok(bytes)
        }
    }
}
