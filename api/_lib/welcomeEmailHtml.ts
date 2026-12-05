/**
 * The welcome email (design 1a, "Indigo hero"), sent once to a new account by
 * api/_lib/routes/emailCode.ts (action 'welcome'). Table layout and inline
 * styles only, so Gmail, Outlook and Apple Mail show it the same.
 *
 * It is the only email besides the sign-in code, so it has no unsubscribe
 * link: there is nothing further to unsubscribe from.
 */
export const WELCOME_EMAIL_SUBJECT = 'Welcome to WriteReady IELTS';

export const WELCOME_EMAIL_TEXT = [
  'Welcome!',
  '',
  'Your first IELTS attempt should not be the real one. Your account is ready.',
  'Practise here first, so test day feels familiar.',
  '',
  '1. Take the free level test',
  '2. Write an essay in a real exam-style screen (timer, split screen, word count)',
  '3. Get your estimated band, with every sentence marked and explained',
  '',
  'Take the free level test: https://writeready.uz/level-test',
  '',
  'You get one free full AI report every 30 days.',
  '',
  'writeready.uz · Telegram: https://t.me/writeready_ielts',
  'You received this because you registered on writeready.uz.',
].join('\n');

export const WELCOME_EMAIL_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light only" />
    <meta name="supported-color-schemes" content="light only" />
    <title>Welcome to WriteReady IELTS</title>
    <style>
      body {
        margin: 0;
        padding: 0;
        background: #e9e9f4;
      }
      a {
        text-decoration: none;
      }
      @media only screen and (max-width: 520px) {
        .pad {
          padding-left: 22px !important;
          padding-right: 22px !important;
        }
        .h1 {
          font-size: 31px !important;
          line-height: 37px !important;
        }
      }
    </style>
  </head>
  <body style="margin: 0; padding: 0; background: #e9e9f4">
    <!-- preheader: the grey line next to the subject in the inbox -->
    <div
      style="
        display: none;
        max-height: 0;
        overflow: hidden;
        opacity: 0;
        color: #e9e9f4;
        font-size: 1px;
        line-height: 1px;
      "
    >
      Your account is ready. Take the free level test and see your
      band.&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;
    </div>

    <table
      role="presentation"
      width="100%"
      cellpadding="0"
      cellspacing="0"
      border="0"
      style="background: #e9e9f4"
    >
      <tr>
        <td align="center" style="padding: 28px 12px">
          <table
            role="presentation"
            width="600"
            cellpadding="0"
            cellspacing="0"
            border="0"
            style="
              width: 100%;
              max-width: 600px;
              font-family: Inter, &quot;Helvetica Neue&quot;, Arial, sans-serif;
            "
          >
            <!-- hero -->
            <tr>
              <td
                class="pad"
                bgcolor="#1b1255"
                style="background: #1b1255; padding: 34px 40px 0 40px"
              >
                <table
                  role="presentation"
                  cellpadding="0"
                  cellspacing="0"
                  border="0"
                >
                  <tr>
                    <td style="padding-right: 12px">
                      <img
                        src="https://writeready.uz/logo.png"
                        width="44"
                        height="44"
                        alt=""
                        style="display: block; border: 0; border-radius: 11px"
                      />
                    </td>
                    <td
                      style="
                        font-size: 23px;
                        font-weight: 800;
                        color: #ffffff;
                        letter-spacing: -0.3px;
                      "
                    >
                      WriteReady <span style="color: #a89bff">IELTS</span>
                    </td>
                  </tr>
                </table>
                <h1
                  class="h1"
                  style="
                    margin: 30px 0 14px 0;
                    font-size: 40px;
                    line-height: 46px;
                    font-weight: 800;
                    color: #ffffff;
                    letter-spacing: -1px;
                  "
                >
                  Welcome! Your first IELTS attempt should not be the
                  <span
                    style="
                      font-family: Georgia, &quot;Times New Roman&quot;, serif;
                      font-style: italic;
                      font-weight: 400;
                      color: #c8f31d;
                    "
                    >real</span
                  >
                  one.
                </h1>
                <p
                  style="
                    margin: 0;
                    padding-bottom: 34px;
                    font-size: 17px;
                    line-height: 26px;
                    color: #d9d4ff;
                  "
                >
                  Your account is ready. Practise here first, so test day feels
                  familiar.
                </p>
              </td>
            </tr>
            <tr>
              <td
                bgcolor="#1b1255"
                style="
                  background: #1b1255;
                  height: 24px;
                  line-height: 24px;
                  font-size: 0;
                "
              >
                <div
                  style="
                    height: 24px;
                    background: #ffffff;
                    border-radius: 24px 24px 0 0;
                  "
                >
                  &nbsp;
                </div>
              </td>
            </tr>

            <!-- body -->
            <tr>
              <td
                class="pad"
                bgcolor="#ffffff"
                style="background: #ffffff; padding: 6px 40px 8px 40px"
              >
                <!-- steps -->
                <table
                  role="presentation"
                  width="100%"
                  cellpadding="0"
                  cellspacing="0"
                  border="0"
                >
                  <tr>
                    <td width="56" valign="top" style="padding: 0 16px 22px 0">
                      <div
                        style="
                          width: 40px;
                          height: 40px;
                          line-height: 40px;
                          border-radius: 12px;
                          background: #eeedfb;
                          color: #4331db;
                          font-size: 17px;
                          font-weight: 800;
                          text-align: center;
                        "
                      >
                        1
                      </div>
                    </td>
                    <td
                      valign="middle"
                      style="
                        padding: 0 0 22px 0;
                        font-size: 17px;
                        line-height: 24px;
                        font-weight: 700;
                        color: #17104a;
                      "
                    >
                      Take the free level test
                    </td>
                  </tr>
                  <tr>
                    <td width="56" valign="top" style="padding: 0 16px 22px 0">
                      <div
                        style="
                          width: 40px;
                          height: 40px;
                          line-height: 40px;
                          border-radius: 12px;
                          background: #eeedfb;
                          color: #4331db;
                          font-size: 17px;
                          font-weight: 800;
                          text-align: center;
                        "
                      >
                        2
                      </div>
                    </td>
                    <td
                      valign="top"
                      style="
                        padding: 0 0 22px 0;
                        font-size: 17px;
                        line-height: 24px;
                        font-weight: 700;
                        color: #17104a;
                      "
                    >
                      Write an essay in a real exam-style screen<br /><span
                        style="
                          font-size: 15px;
                          font-weight: 400;
                          color: #5b5878;
                        "
                        >Timer, split screen, word count</span
                      >
                    </td>
                  </tr>
                  <tr>
                    <td width="56" valign="top" style="padding: 0 16px 26px 0">
                      <div
                        style="
                          width: 40px;
                          height: 40px;
                          line-height: 40px;
                          border-radius: 12px;
                          background: #eeedfb;
                          color: #4331db;
                          font-size: 17px;
                          font-weight: 800;
                          text-align: center;
                        "
                      >
                        3
                      </div>
                    </td>
                    <td
                      valign="top"
                      style="
                        padding: 0 0 26px 0;
                        font-size: 17px;
                        line-height: 24px;
                        font-weight: 700;
                        color: #17104a;
                      "
                    >
                      Get your estimated band<br /><span
                        style="
                          font-size: 15px;
                          font-weight: 400;
                          color: #5b5878;
                        "
                        >Every sentence marked and explained</span
                      >
                    </td>
                  </tr>
                </table>

                <!-- button -->
                <table
                  role="presentation"
                  width="100%"
                  cellpadding="0"
                  cellspacing="0"
                  border="0"
                >
                  <tr>
                    <td
                      align="center"
                      bgcolor="#d2f251"
                      style="background: #d2f251; border-radius: 16px"
                    >
                      <a
                        href="https://writeready.uz/level-test?utm_source=email&utm_medium=welcome&utm_campaign=welcome"
                        style="
                          display: block;
                          padding: 20px 24px;
                          font-size: 19px;
                          font-weight: 800;
                          color: #17104a;
                        "
                        >Take the free level test &rarr;</a
                      >
                    </td>
                  </tr>
                </table>

                <!-- sample result -->
                <table
                  role="presentation"
                  width="100%"
                  cellpadding="0"
                  cellspacing="0"
                  border="0"
                  style="
                    margin-top: 30px;
                    background: #f6f6fc;
                    border: 1px solid #e3e2f3;
                    border-radius: 22px;
                  "
                >
                  <tr>
                    <td style="padding: 24px 26px 22px 26px">
                      <table
                        role="presentation"
                        width="100%"
                        cellpadding="0"
                        cellspacing="0"
                        border="0"
                      >
                        <tr>
                          <td
                            style="
                              font-family: &quot;Courier New&quot;, monospace;
                              font-size: 12px;
                              letter-spacing: 1.5px;
                              color: #5b5878;
                            "
                          >
                            SAMPLE RESULT
                          </td>
                          <td align="right">
                            <span
                              style="
                                display: inline-block;
                                background: #d2f251;
                                color: #17104a;
                                font-size: 12px;
                                font-weight: 700;
                                padding: 4px 12px;
                                border-radius: 999px;
                              "
                              >Example</span
                            >
                          </td>
                        </tr>
                      </table>
                      <p
                        style="
                          margin: 16px 0 18px 0;
                          font-size: 24px;
                          line-height: 36px;
                          font-weight: 800;
                          color: #17104a;
                        "
                      >
                        Your band
                        <span
                          style="
                            font-size: 42px;
                            color: #4331db;
                            letter-spacing: 2px;
                          "
                          >6.5</span
                        >
                      </p>

                      <!-- one row per criterion: label + score, then a bar -->
                      <table
                        role="presentation"
                        width="100%"
                        cellpadding="0"
                        cellspacing="0"
                        border="0"
                      >
                        <tr>
                          <td style="font-size: 15px; color: #17104a">
                            Task Response
                          </td>
                          <td
                            align="right"
                            style="
                              font-family: &quot;Courier New&quot;, monospace;
                              font-size: 15px;
                              font-weight: 700;
                              color: #17104a;
                            "
                          >
                            7.0
                          </td>
                        </tr>
                        <tr>
                          <td colspan="2" style="padding: 5px 0 14px 0">
                            <table
                              role="presentation"
                              width="100%"
                              cellpadding="0"
                              cellspacing="0"
                              border="0"
                              style="background: #dddcf3; border-radius: 6px"
                            >
                              <tr>
                                <td
                                  width="78%"
                                  height="8"
                                  bgcolor="#4331db"
                                  style="
                                    background: #4331db;
                                    border-radius: 6px;
                                    font-size: 0;
                                    line-height: 0;
                                  "
                                >
                                  &nbsp;
                                </td>
                                <td
                                  height="8"
                                  style="font-size: 0; line-height: 0"
                                >
                                  &nbsp;
                                </td>
                              </tr>
                            </table>
                          </td>
                        </tr>

                        <tr>
                          <td style="font-size: 15px; color: #17104a">
                            Coherence &amp; Cohesion
                          </td>
                          <td
                            align="right"
                            style="
                              font-family: &quot;Courier New&quot;, monospace;
                              font-size: 15px;
                              font-weight: 700;
                              color: #17104a;
                            "
                          >
                            6.5
                          </td>
                        </tr>
                        <tr>
                          <td colspan="2" style="padding: 5px 0 14px 0">
                            <table
                              role="presentation"
                              width="100%"
                              cellpadding="0"
                              cellspacing="0"
                              border="0"
                              style="background: #dddcf3; border-radius: 6px"
                            >
                              <tr>
                                <td
                                  width="68%"
                                  height="8"
                                  bgcolor="#4331db"
                                  style="
                                    background: #4331db;
                                    border-radius: 6px;
                                    font-size: 0;
                                    line-height: 0;
                                  "
                                >
                                  &nbsp;
                                </td>
                                <td
                                  height="8"
                                  style="font-size: 0; line-height: 0"
                                >
                                  &nbsp;
                                </td>
                              </tr>
                            </table>
                          </td>
                        </tr>

                        <tr>
                          <td style="font-size: 15px; color: #17104a">
                            Lexical Resource
                          </td>
                          <td
                            align="right"
                            style="
                              font-family: &quot;Courier New&quot;, monospace;
                              font-size: 15px;
                              font-weight: 700;
                              color: #17104a;
                            "
                          >
                            6.5
                          </td>
                        </tr>
                        <tr>
                          <td colspan="2" style="padding: 5px 0 14px 0">
                            <table
                              role="presentation"
                              width="100%"
                              cellpadding="0"
                              cellspacing="0"
                              border="0"
                              style="background: #dddcf3; border-radius: 6px"
                            >
                              <tr>
                                <td
                                  width="68%"
                                  height="8"
                                  bgcolor="#4331db"
                                  style="
                                    background: #4331db;
                                    border-radius: 6px;
                                    font-size: 0;
                                    line-height: 0;
                                  "
                                >
                                  &nbsp;
                                </td>
                                <td
                                  height="8"
                                  style="font-size: 0; line-height: 0"
                                >
                                  &nbsp;
                                </td>
                              </tr>
                            </table>
                          </td>
                        </tr>

                        <tr>
                          <td style="font-size: 15px; color: #17104a">
                            Grammar
                          </td>
                          <td
                            align="right"
                            style="
                              font-family: &quot;Courier New&quot;, monospace;
                              font-size: 15px;
                              font-weight: 700;
                              color: #17104a;
                            "
                          >
                            6.0
                          </td>
                        </tr>
                        <tr>
                          <td colspan="2" style="padding: 5px 0 0 0">
                            <table
                              role="presentation"
                              width="100%"
                              cellpadding="0"
                              cellspacing="0"
                              border="0"
                              style="background: #dddcf3; border-radius: 6px"
                            >
                              <tr>
                                <td
                                  width="58%"
                                  height="8"
                                  bgcolor="#4331db"
                                  style="
                                    background: #4331db;
                                    border-radius: 6px;
                                    font-size: 0;
                                    line-height: 0;
                                  "
                                >
                                  &nbsp;
                                </td>
                                <td
                                  height="8"
                                  style="font-size: 0; line-height: 0"
                                >
                                  &nbsp;
                                </td>
                              </tr>
                            </table>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>

                <p
                  style="
                    margin: 26px 0 24px 0;
                    text-align: center;
                    font-size: 17px;
                    line-height: 24px;
                    font-weight: 700;
                    color: #17104a;
                  "
                >
                  You get one free full AI report every 30 days.
                </p>
              </td>
            </tr>

            <!-- footer -->
            <tr>
              <td
                class="pad"
                align="center"
                bgcolor="#1b1255"
                style="
                  background: #1b1255;
                  padding: 28px 40px 30px 40px;
                  font-size: 13px;
                  line-height: 21px;
                  color: #b9b3e6;
                "
              >
                <a
                  href="https://writeready.uz"
                  style="color: #ffffff; font-weight: 700"
                  >writeready.uz</a
                >
                <span style="color: #7d74c2">&nbsp;&middot;&nbsp;</span>
                <a href="https://t.me/writeready_ielts" style="color: #c8f31d"
                  >Telegram</a
                ><br />
                You received this because you registered on writeready.uz.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
`;
