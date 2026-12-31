# Feed the DJ mix into Triad

| Setup | Signal to use | Select under **Mixer** |
| --- | --- | --- |
| CDJ-2000s and Xone:92 | Xone **RECORD** output into a stereo USB audio interface | Interface inputs 1–2 |
| Serato on Windows | Serato's virtual master feed | **Line 1 (Virtual Audio Cable)** |
| Serato on macOS | Serato's virtual master feed | **Serato Virtual Audio** |

## Pioneer CDJ-2000 and Allen & Heath Xone:92

You need two line-level inputs on the laptop, usually supplied by a USB audio interface. The standard Xone:92 has an analog recording output. This setup needs no CDJ driver, Xone driver or network link. The interface may need its own driver.

1. Connect each [CDJ-2000's AUDIO OUT L/R](https://downloads.support.alphatheta.com/manuals/CDJ_2000_DRB1475_manual.pdf#page=11) to a separate Xone channel's **LINE** RCA pair. Select **LINE** on those channels. **PHONO** is for turntables.
2. Leave the PA and booth outputs connected as usual. Run the [Xone's rear RECORD L/R RCA pair](https://www.allen-heath.com/content/uploads/2023/06/Xone92-User-Guide-Issue-4.pdf#page=17) to interface **LINE 1** and **LINE 2**. Use dual RCA to dual ¼-inch TS for compatible jack inputs, or stereo RCA to RCA for RCA inputs. Use one plug per channel.
3. Connect the interface to the laptop by USB. Set both inputs to **LINE**. Start with low input gain, play a loud section and raise the two gains evenly until both meters show signal without clipping.

The [Xone:92 recording feed](https://www.allen-heath.com/content/uploads/2023/06/Xone92-User-Guide-Issue-4.pdf#page=35) is nominally −10 dBV. It follows the music mix and channel faders, so changing the main output volume leaves the spectrum level alone. [The mixer excludes its microphones by default](https://support.allen-heath.com/hc/en-gb/articles/4403303538449-Xone-92-No-mic-signals-getting-to-Record-Outputs).

### Interface drivers

- **Windows** — Install the interface manufacturer's Windows driver if required. Check **Settings → System → Sound → Input** for the stereo recording pair. Triad uses browser audio capture and needs a Windows recording device accessible through the normal [Windows audio system (WASAPI)](https://learn.microsoft.com/en-us/windows/win32/coreaudio/wasapi). Triad cannot open an ASIO-only channel. If only a DAW sees the inputs, expose the pair as a WDM recording device in the interface utility if supported. [Focusrite's channel settings](https://support.focusrite.com/hc/en-gb/articles/360010711620-Expose-Hide-Windows-Channels-for-non-ASIO-Windows-apps) illustrate this. Close any application holding that input exclusively before retrying.
- **macOS** — Check that the Core Audio input appears in [Audio MIDI Setup → Window → Show Audio Devices](https://support.apple.com/guide/audio-midi-setup/ams1010/mac). Class-compliant interfaces use the built-in driver. Install the manufacturer's software if your model requires it.

## Serato DJ Lite or Pro and Numark Mixtrack Platinum FX

The [Mixtrack Platinum FX unlocks DJ Lite](https://serato.com/dj/hardware/numark-mixtrack-platinum-fx). It is class-compliant on [Windows](https://support.numark.com/en/support/solutions/articles/69000817341-numark-windows-11-compatibility) and [macOS](https://support.numark.com/en/support/solutions/articles/69000820244-numark-macos-11-big-sur-compatibility). No extra Numark or ASIO driver is required. The digital route below works in Lite and Pro without OBS or a separate capture interface.

1. Connect the controller over USB and keep the PA and headphones on the controller. Open Serato with the controller connected.
2. On **Windows**, install Eugene Muzychenko's [Virtual Audio Cable](https://vac.muzychenko.net/en/download.htm). Serato recommends VAC Lite for this route. Its license covers private home use without income. For gigs, use an appropriate paid license or the physical route below. The trial adds spoken reminders after 30 minutes. Keep your normal playback device selected.
3. In [Serato's audio settings](https://support.serato.com/hc/en-us/articles/360001784415-Getting-Serato-DJ-Pro-Lite-ready-to-Live-Stream), enable **Setup → Audio → Make Audio Available to Other Applications**. On **macOS**, accept the bundled **Serato Virtual Audio** installer when prompted and confirm the setting remains checked.
4. In Triad, choose **Mixer** and select [Line 1 (Virtual Audio Cable)](https://vac.muzychenko.net/en/manual/install.htm) on Windows or **Serato Virtual Audio** on macOS. This carries the Serato music mix even when the laptop speakers are silent.

**If you need the controller microphone too**, the [hardware mic is outside Serato's virtual feed](https://support.serato.com/hc/en-us/articles/360002064496-DJ-Hardware-Microphone-Recording-Capabilities). Take a recording feed that includes the mic from the venue mixer, or route the [Numark's single stereo RCA master pair](https://www.numark.com/product/mixtrack-platinum-fx) to two interface line inputs. In the latter setup, use hardware direct monitoring in stereo to feed the PA from the interface. Check that signal path before the set. Triad does not play audio through the speakers.

## Check the signal in Triad

1. Open [Triad locally](http://127.0.0.1:5173/) with the dev server running, or use the address printed by Vite.
2. Open the **Mic** dropdown, choose **Mixer** and select the recording device listed above. Allow browser microphone permission for line and virtual inputs too. The button shows the active source.
3. Play a track and move the channel fader during soundcheck. The spectrum should rise and fall with the mix. It opens automatically when audio starts. Press **V** to hide or show it, and **A** for optional tempo tracking.
4. If the graph stays flat, check the operating system's input meter first. If it moves, reopen **Mixer**, reselect the same device and check browser permission. If it stays flat, check the recording feed or virtual routing upstream.
