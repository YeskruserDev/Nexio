'use strict';
// made by ur local weird furry tech dude — coded by kaffein (fork changes)
/* =====================================================================
   Nexio 2.9 — dev kit (Ctrl+Shift+D): page timings, framework sniffing,
   element outlines, edit-page mode, responsive viewports, user agents,
   copy as cURL. A JSON viewer for API responses. Slop lives in here too.
   ===================================================================== */
Object.assign(I, {
  terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M13 15h4"/>',
  devices: '<rect x="2" y="5" width="14" height="10" rx="1.5"/><path d="M6 19h6M9 15v4"/><rect x="17" y="9" width="5" height="10" rx="1"/>',
  outline: '<rect x="3" y="3" width="18" height="18" rx="1" stroke-dasharray="3 3"/><rect x="8" y="8" width="8" height="8" rx="1"/>',
  grid: '<rect x="3" y="3" width="18" height="18" rx="1"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
  rotate: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9"/><path d="M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-14 5.3L4 15"/><path d="M4 20v-5h5"/>'
});
Object.assign(DEFAULT_SETTINGS, { devToolbar: false, jsonViewer: true, devConsoleHello: true, devSlopUnlocked: false, devExperience: 'intermediate' });
nxAddSection('browsing', ['developer', 'terminal', 'Developer']);

// 72px Slop for places that can't load app files (page consoles, JSON pages)
const NX_SLOP_MINI = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEgAAAA9CAYAAAAOAi81AAAZcElEQVR42tWceXiU1b3Hv+ecd2YymewhCQmBsIpBMEiCLCGERRTR60KJKJsb2NYdDXTx2jTY9mlvr9per8pV22pdqoCKiLhVSIBaF7YACQmQhOx7JjNJJjPzvuf87h8zE5MYwpJwl/M88zwzYd6Zcz7v7/f9LecMwOAGCzwZNmzYv3GurQcAxhgAcPzfGwyA8D3rnjpycnIuzVyJiN+YemOw0+n8Y35+fufPNm6gYdHRfwYQPASQ2BBOVeTk5HD/nJCSkhJh5lr2vLlzf05EEf61sCG9E/4PDLl20bXf0HdD/+D99+iycePyAYQNFpL/OwYLuRsMgKS4uLgZMdExf9v8wgtUX1dLJOWJHTt2TNuyZYsYSkicMQab1fbbl/7rv4iIdLfbrQzDICLyfvzRTkoaNTIfQCjnZ4XE+jz6jthBuitjjEEIAQBzpqakbJuTPrthdFKS/uGOD48TURcReYmIHnzggQYAVv97Bw2Jcc4RFxdnu+H665sMw5BEpKSUpJQiXdeJiPSPdu6k8WPH7gEQ6l+k5l+olpWVJTjnEEJACAHOOYiIZWVliaysLAEA6TNnHJ45PW03gKmc88D15+1SnHMgM1MzmUy/WrZ0qTx29CgdOXyI/v7ZZ0RE5PV6iYgMh8Mh02fN2t3DKwbvz/4JX/OrTZt0IpK6rpNSqvvhtyR954c7aOKE8ccADGOMwX9dYJgAWACY/c8BAJqmAQD/xZNPHq+trqYZaWm1AJL8kMUFzC9yWGTk1mf+/fdk+O6aJCJFRKTrupJSEhEZTqeTMtLTtwY0ddB0Aoo/etSoj44eOUJEZBiG0QuQUoq8Hg8Rkb43L0+NHzduL4DrAaRrmvbIxIkTn75hyZLiDdnZZdmPP1a6euWKsrTU1E/GJCVtDg0OXsIYw4bsx48SkbH775/TjLTp1QBSz+VuqampJs45LEJcd/X0tJPvvPUmEZHhnyRJKSkw156A0mfN2j5UgLj/7iSuWbmyg4hISqn6wlFKESlFXq+X/vTKK/rM6VfTNQsX0F1rVss5s2ZR/p495PEBJCIipRS1trTS0YIj9ND99xOAtx599JEGpXw3vLysjGZNn14GIMR/g1g/ehZwwZuvX3xdc2VlpU7kM56A+/d8XBJAmZmZmv8u3vKyT5yNvu7VdxJ3rVlD4SGh8u0331RERA5Hmy4NqfvY+obf/A0i0omIfrJxI925ehUREbn9lvj2W29ReFjYH/txtW4x5kD27bfd5mlpaSYiUuea2yUBBADDY2Of+OrLL4mI9P7cKzCBgGj/cN06AkAbsh8P+H635QTeK6UMCLxqa7Mbq1fcodra2sivGURExprVa7oAXMcZD0BifmDBoTbbixuzN5DH7VZEpM42r/4AzZk9+70hAbTFF2H4zOnTP6uvqzur/vSZBLk6O+m3v/k1Zaan078sWUKv/vnPVFJcPOB1ZaWl5PG4yW+miojUiaIiT2J8/Fch8SHD/K7GExMTrYkJidvef+89CgjxueD0A+jdoQAUuFuRd65e3eaPVOo8J9I9dnzwAf1o3TrasP5R6urqIr+OfV/D+liZ7oMkN7/wvAvA7wNpQkhw0B/feP0NIiLP2fTmnIDS07cNBaCAQM948udPqHP5eN/JBN4bGNIwSA2wmL4LDUQgIvLcftvy5sjIyJFWs/mWhx58wKvruu71es8bzvc0aIAwzy+iNgofPWYMu0DTgxACRAQpJaSU4EL0Khj7u6bvayICAPPatfdGCeC9zPnzX87d9JSmaZoQQnzvmgtY2Fkv1C7i8zwXm4wzxroX4V/shWaoICJkZGayOXPmpK1aswaRkZEwDCNQUlxsaaCGEhC72Ds1+BLZ971msxmvv/mmEprGiIgNBo5SCl6vF0MK6H+7qUNECAkN5RdriT2uo8ryctRXVzsBYN68eRyAGjygi5zUUA6lVL9adYGA2LHjx9HW0bGfMYb8/HwMRqQDtqP97+PprWeDicwWsxkOh+PbAPfBAfKRYRaLBf/fRwDu8WPHVX9gLg6QH5PD4fh/DYeIIISQra0t7P0d278CUKKUYoOyoJycHFKkAKC8pKTE5Xc4+p9clFIKSqnuXCrwUH1eSynPR7/oyKFDqKyo/ByAmjdvnrjgKEZEbOs//xk0wWq11Dud1tI195n++varppNHjzlrq6qCo6Ojwa1WHyn/As5myv1FG875eetIn2bbhQhxf3kPARDvvvueu8Pl2u4XaHVBgHadPGn5xz8ORcfoQnUBItRiu+JM5ZkR6x/dULhm+dKaM+XlwxPi45UiEvB3C4dyEX0hNzU2wt7aCjCgoqISp06W4PTp0wh0KrkQ8AmuE7GxsXg8OxtBViuUUr1uAhFBcK7aHQ5RUHD4qK7rBUTEGGPnBYgBoF27dllCmpyLAIy0BJscUik3U7hcCO4ODza1h4WGtjnbnYCmQRkGNE1D6alTOFJwBGbNhM7OThwvLILDafc7IYPJZILJbALAoUghfvhwrFixAnHDh4OI+rUkpRSEENibl4c777oTra12cMbQ5nQCAJ74yU+QNGoUQm3BeHHzi3C0d+Cx7A2oq62FcRY3U0qBc66+2L2bFxQUbgdA8+bN0wAY5wOI9uzZo5lMwdPA2CIiipXS0BhEKwCNMV5d1+wKTrnqqvJ9e/chfU4GrDYbiAgEwG63Y+eHO3DwwEHcd9fdmJY0DtEJw/HiX/6CT7744ntfHmSx4P4HH4SUst9SIWBdBUcLcKaiEpwxKCJo/jru6rRU3LQsC9ANXDF+HG6/dy3mzZ+PUUlJUEp9DzwRQdM0am1pNr380ktKUsdf/e4lzyuKEZGA1TqchEUQUR3jcDFiCiQJhCDBRdzJE8cX33jLsuPlZ8prP/3kY6ZpmlJKYfyECVi77j5Yg4PxxMaNePI3v8Hd69bipttXIDExEUIIBFksMGkagiwWCCG+u8vncLPOjk5wzqFpGoTflQ3DQGl5GaTDCWdVFSZPTsGk5GQ88/TT3WLeX+bc0d7O1q27z74nf/dyl4tqiUgMFGx6AcrLyzNpJMZzpTwEOg3ADjCDGBsBUCQxsgFqpMkU3Jg8+cpt7777Lj9TXqq4v9KuKC9HyYkSLMjMhGxsQofDAW9LE8qrKr8XZaSUF6BZ1G0RgQcAmMwWCE3ziT3nWLV8OUpPn0KP/bDuYRgGcc7VF3//e9f2Dz540OuV2zRNI875gCGv1wybmpoUDOkGVBxnyqIUdDBWy8CawFinSZh0qzWktbGhLvH2lfd+Gxwc+uHbb/1Ngy+rVXv37UN0VBSSRoyEoesQmgbBAEaqV6YZGK6OdvTdJ7+gNFgZABEY51BdbkxNngRXZydqa2t7tkcCBS5JKUVkVFSlUmq/lHKslDJeKRU30Hf00qCEKVMs1NxZq2nyjJTaVGJUTwxVgqDpUo5taW4erhtebtZMo9raWsIefGzj25GhliDG2EIAvK3NjinJybCE2OBqafWHcYKS/eof7Hb7xVXH/oVbNHN3EJBKIjI8HLZgG9xuTy/X4pzjlZdf4tvf347IiIiJGx/PrnC2t7vNFnOn2+Wi97fveL2ppekxv8H0X6wSEfvsywJrqBBSKTPpymMRHB6P19O8YO7smuzH1i9tamxcOnnKZJdJmMxOp1MaSpLX4ykcmZjIf/zQw8UlJSWjJoxMDIYi8u9UggkzYmJi/WLZe6kxsXHnUdn4AARqL8YYDKUQZLFgyqQpgO4F499FKFJ9ekN+64yOHoYNGzZgdno6TGYzAAQBCHrjr6/hnS1bXP5NCd43H+I9cg2Kthge7vEww/BaGEczgXWZuRZXVFQ1YtLkq6oSExNNKSnTP8pYuHjz7HkLX5uWNusVh8Mxc+/efVs459dVVVa1DE9I8N1h5rt7zGRGyhWTuyMKYwxKKZhNJsybP/97WXJPtwjgnDTZd71hGIFtaowdOxaXTRgP3eMFhwQjCS40/85s788gIty6dCky58+HyWyWAOjbr7/GvXffrZ544l9fc7S3bwLA+4tmvM/OpFPXgjtNJkMFm61VkFTLNRHT1FKXlrngukMjRiV9vGvXB8tcLneLzRbRMXrsRPf1N976+q133PEWgPaIiDCttKwM4NzHiDGQoSPlyikwmTR4dR1CCEilcN21i5CSkuITW5Op1z59z+xZKcI1i67BTTfc4LMew0CQxYLHHn4E4WGhMKQBYiYIYUaTow31zc2w+Cyk35Thqy+/FA8/+KC+ctXKj//86qszKqur7wLg9bsWDQiIMUYZGVfalVItLpe3y2QSjWDMbTIJd1Vl6YiFi2/8UEpV/Oarm+8JDw+rdTrtrujYhH3DIoY7ANhmz5yl9uTlocvhgIkLMADejk5cP/8a/Ppffw6b1QqvrmP+3Ll45ZU/QWgadK+O2poalBSfQFHhcbS0tHQvyOeWBKs1GH957TXs27cP27Zuxa6dH+L222+DJ9AJJAIEh6HruP7axYiLi+u+PgCms7PT+OnGDd6VK1fufO7552ecOl26hHN+4Cw7tefuDh44cMAkpYyW0jRRQU1QiqK4YPYQq1W+tPm5Z4KtQW0/fCh7o8erOxtqqsOGXzbxcIxN7Hn5+f8YsfLmH1B8QgIjf2HJADCLGUeKiuBoc+CqtDTExvn0Jz9vD1avXIX2jnZ4PF68/PIrWLl6Va8+c0Boe+VGDgc4AZIDZgXoznbw8FBYw8JAPZr8/mzcOHzooJiWmvYsgMeFEDAMg/l7x+qi26d79uyJMJlCryLG5jFGjEh6Nc3SxUHWj3e+d6+ue9TYcZd/kZK+YHOMyzmOnI7N1ujwyIjJyVCuLtbZ0oqg6ChoQgPXBEym70w/kAe5XC4cOXQIihQ440ieNAlR0dH91lABa2CM+aBzDsPVhYIXXkFzSQmufvKniByVCADQdR2apgXgUm1NjVy9atWZk6eLV1RV1R1gjHEAclD95R07DgRHxbB/ASFDkdQ4Y1IZskICVfMyZtSsWH7bm7Hx8c5fPbxhV/4fn3+U19VploQESrtnNfvmjXdAMVG4Jvuh7mhCfiHuWcX3V4Ods4D1u09nYzPyf/cHWDsbAUm48v6H4PF4cWTHx4iakoyZK7K6hV8IIQsOHxZLlizZHxwScs3KlSv13NxcOlfLZsDtgMcfvw8eXU0QnI2GYgZjrFJCHTCZTc0nT5yKyNv9+Q+yN25IGpkwPF3ERvERo0eicfsXrOLwMdhGJmDK0hsQFBnZC0Z/LY6+EexcLRDyJ4dNFZXoaG7FzB/dg7J/HkLDp3moKS5FVFIixsxNhy06qtvSpJQ8YcQIXUo1etu297z5+Xn5/vVfPKDU+1LFMDkiiTNMBqcaAhVSl1elzpzR+R9P/+7u8RPGzb59+R3KwwixY8ag09XFunQvrrjzNiTfsRRBw6J9UeACMuXzKT8CAENihmHMrOlgoeFwtNgRmpiAtPvvwphFCxAyLDqQS5FSCiBiBPCZM2dSSfGJ1OOFhW9zxu0E4gNBGrBhFhmUzoTb7VKKahmRICCcmTRzbU2traysNGPZsmyC4MwEM5dSYvi0FMSnXgXyWwVj7Lzg9IQSsCZ/PUX+5+xs+kBE4AxIu3OFr+ZSCoZhdEdlIQTr8fmMA2zGjKsj3tmyJQkMFaCBZWZAQJMAOBiTipRijCcwUsHWEFv1ga++toaFhY6aljadKQUSQpA/GnDDMNj5dAoDoiuEQE11NT7e9RHS52QgedKkbmDP/vvv2T1r1yE8IuJ7ot1fn4cBYEpBaFpgPkIpZbz15htOe2trVE1NjVF8ovjUiZKSwyEhISc62jsY2MBRbEBAbrdbU8rwcsFdIOiKKMkcFGyqKD85Zvbs2XXhERHDAFh1XYeh60JoAmazRQJgUkrG/Udcv6cfjCPwT16PB/n5eSg9dRr79+5FULANU6+aSqdPnaYvdu/+5oGHHxkJYAT5234DwVa+fo8ydJ3v2rVLfPThh44Zs2f/+N57790NIM7fFCsF4DnfLdAB3/L5gQPhwR6kgrO5UqoIUjI+IjKq8YN3/3bzqZPFlnHjxukmTYsqLC5prqmpOWQLDp6ek/OLhOlXzwDzWYFhGIYIgOqupXQvdu3cCbPZV2wWnyxBdFQUrp4xA4WFRXA4nWpYdDTmz5//fkhY2EkAP1NKKX9o7gumpwWLzz/9lD333HMtBw8eeKO2vuE/AZz2ZeSq252ffPJJfj4RbEBARMT27z8Wwbk3XYFmATCIyBwUbGWFBQcnFBw8dHTfPw/+xWIxm2QQ6/h69+4GAFdFR0Y+8sD990c98NBDC2Pj4oJ7uYGUqKurQ8Hhgyg7fRo1tXXQDQNz5mQgfW4GYmJi+3eds6QC3Nd8Z16PB8eOHsXrr79ubNmyZXtdQ8PPwdgpzhiklJwxRjk5OQy5ucj1QaFB77Pn7NmjLeChMcKMG0E0VSk4mGACilpDw8ILJ06ecNzK+ZlA64GIOOdcBUJ1Tk5OQmZmxoNOR/u9ycnJMe6uLlZUWIjammo0NdSjsrIKEdHRWHvfOlw1La2XQPeIVkoIwfvmRQE4ZaWl7N9+9ztUVFQcOVFYeKCipuYtMLaHM4aMjAzNX5krXIrfQxAR3/vt8RHC8N5CjK6EImJAJxgvMaSs8bi6jgthdhUW2ttaW7/W8/LyOACcOHHiNgA3NTY2PgCgJXnixNx77rrzF56uLtVit/P6hgYYXh0ZczNwx6pVGBYTe0H77KQUuBBUXFSE7Oz1zR99/NktAL4CoHq4Eh8smHOK9C8B3AAyeZXSGYcHgK4IlZyTFFBNYWGRLpOJWybMYJYlM3O9OTk5Kjc3V4WFhTWtXH7b8oQRiRma4K2uLteopsZ6lJ4qZWcqK8E1gY0/+SmW3ba8V8lxoUdgwiMj0dbmtFmt1kqv16smTpxoLioqkn4wQwJnwEQx75e/RHl5dSjT2GUAjyXATUATgFapG5Uej+FWiunXZsywAwyLFt0Sm5AQnrJ40eJbx40dneb1uMJbmltiayorLUcKjsIUZGWLF1+H+Ph4fP75Z2h3tCE17eruwvJC9tSVUiwsLIwmjB9v3rVr53SHs31/c3Nz06XY7WUD/J0++fLLKBtpt3BgrFLkNpSqNlmCKkJiYmqMTp132hvGNTfXh1aVnp4KjkW6oU/ljPHKM2WqubGB1dTUo83ZQdctWcwfWf8Y4hMSAr1v6LqO+Pj4QR1/EULQ/r35bP36x2oOHDo0mTHW5j9nqC41oEA1H8SYbQnXWHJwsNVtC7G1NtU3WWtqSqdyYBLnLNXwuINcHZ1ostvR0twIR5vDaKiv0+rrGlHf0mw88/Qz2tKsrG53AtCrjTGYYRgGTCaTsW3rVu2eu+9+P/mKK+765ptvOs/W/BpSFwOA0aNHq1mz5nQpkvHlJ08syN/96S3/yPtkhb2pdrr0ukYpKTW7o41q6xtUQ32dqq+pMUrPVJpqG+pP2ttaluoK+50Ox5KZs2Z3hYeHmQN9nUBiN9jzPf79MTZlyhTFBZ+49Z0tbYaU+zMzM7WKigp1qS2IAaA/vPiHCS3VjTvsLc2X79v/DwRrEmNHJ8nQkFAWNyKJkTCzhvo6o76mRquurUVZde3P7Hb7i74qhYGIMsaOGfPus88+G3PTzTeTP8Me0lMfnHPqaG+nBfPn13978GAqETWcTzPsvG5CvzmQ7+/01FNPjPv2k8+fEUpeXldXq7e0tigoRRXlpaKuqoJXV1dQ2emTsqy0TDtTXVPb0ma/3W63/xaAA4DZ70I8IjwsZCh1oa9oG4bBQkJDVe6m3ITw0NBczjllZWVdurOUgWP+v1j7g29e3nAf/eqRHxnTp15BI+IiaPzIeBoTG0Wpl4+XC2bPpNlp0+jyyyZsi0pMHNEDugaAmUymqYsWLnRVVZyhwE+Seh4mH8rh/1y59p57XACmDcHPOc9qQWzTpk0KQJhydQ1Liov0REqHN9EG94jhw92tzk5Xh9fwOLs6eF1j/ZGm1rYfFJ88tay1urrGr2kqKyuLAFBkeOTaTU89ZUkcleQE4BJCuBhjbimlWyk1pA/DMNwAXMuyllmjIiJu5JxTZmYmvxSJIikixgCns6vjaHV1tXQ525zXp10p3s4rUJ1ujy081OYwIP7mbO96qaGhoTMH4P4aRwIQW7dulTabbf7cuXNuNZvNp48WFLCWlhZWXFyskpOT3fPmz1eGYXB/LTU0CZ0vMtKMmTNNU1NSFuzOz38jPz+/fLBZtXaWLJoBUKOSL3uxub7lPoejlTnaOwxHe6fVrGmHQkyWP5VV1FQCQFYWRO7WXs1vAgCb1Ta7qKjo1WVLs47ohke0Ozulo8NRueqOO+Jnzpq1JigoyOs/FzhkQ9d1REREGg+vXx955NixjNbW1rLBnutmA2z7MgbQ0xt/eHXJsRNzTtc2WKvb3AdPVVR8Qt/BlWfJN1hCQkJibW1tVa82KWNYuGDBwhde+M/rJ0yY2O5vhQz5cUbOufbAj3/Y+sLml55jjHkHk29pA5CjnJwc/nhu7jcAvgESrUB1Vw/tMgaapB8Oy8rK4gDQ2NjI8vPzyev1OoUwFQFwa5o25JEmkIxOmnwFBxABoHEwJciAHcXc3FyVkwO+KReKfHD4BRSDDABt3bpV9nzd3t7eCOC4HzC7FCfwhRA0Zsx4brPZ0NnZCfwP/r8Xgx6LFi2yNTU1hRJRCBGFXqJHSENDQ0jgN/iDGf8NrsNHIZj53DEAAAAASUVORK5CYII=';

const NX_VIEWPORTS = [
  ['full', 'Full', 0, 0],
  ['phone', '375', 375, 812, 'iPhone-ish phone'],
  ['tablet', '768', 768, 1024, 'Tablet'],
  ['laptop', '1280', 1280, 800, 'Small laptop'],
  ['slop', 'Slop', 200, 169, 'Slop-sized']
];
const NX_AGENTS = [
  ['', 'Default (Nexio)'],
  ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', 'Safari on iPhone'],
  ['Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36', 'Chrome on Android'],
  ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0', 'Firefox on macOS'],
  ['Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'Googlebot'],
  ['Mozilla/5.0 (Slop; Cat 1.0) NexioDevKit/2.9 (it is a cat, please be nice)', 'Slop', true]
];
const NX_DEV_EXPERIENCE = [
  ['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']
];

function nxDevExperience(value = S.settings.devExperience) {
  return NX_DEV_EXPERIENCE.some(([key]) => key === value) ? value : DEFAULT_SETTINGS.devExperience;
}

function nxDevExperienceOptions() {
  const level = nxDevExperience();
  return NX_DEV_EXPERIENCE.map(([key, label]) => `<option value="${key}" ${key === level ? 'selected' : ''}>${label}</option>`).join('');
}

const NX_DEV_TIPS = [
  'git switch - takes you back to the branch you were on before. like cd - but for branches.',
  'git add -p stages a file one hunk at a time, so your debug prints stay out of the commit.',
  'in the DevTools console, $0 is whatever you last picked in the Elements panel.',
  'copy(anything) in the DevTools console puts it on your clipboard. even big objects.',
  'console.table(rows) prints an array of objects as an actual table.',
  'git log -S "someFunction" finds the commits that added or removed that text.',
  'structuredClone() deep-copies Maps, Sets and Dates too. JSON.parse(JSON.stringify()) does not.',
  'npm ci installs exactly what is in the lockfile. use it in CI, not npm install.',
  'git commit --fixup <sha>, then git rebase -i --autosquash, and the fix lands in the right commit.',
  'CSS :has() is a parent selector and it works in Chromium. form:has(:invalid) is a fun one.',
  'Ctrl+Shift+D opens the dev kit. it has a responsive mode and a user agent switcher.'
];
const NX_DEV_OUTLINE_CSS = '*, *::before, *::after { outline: 1px solid rgba(255, 70, 150, .5) !important; outline-offset: -1px !important; }';
const NX_DEV_GRID_CSS = 'html::before { content: ""; position: fixed; inset: 0; z-index: 2147483646; pointer-events: none; background-image: repeating-linear-gradient(to right, rgba(255, 70, 150, .16) 0 1px, transparent 1px 8px), repeating-linear-gradient(to bottom, rgba(255, 70, 150, .16) 0 1px, transparent 1px 8px); }';

/* ------------------------------------------------------------ hooks on each web tab */
const nxCreateView10 = createView;
createView = function (t, url) {
  nxCreateView10(t, url);
  const v = t.view;
  if (!v) return;
  v.addEventListener('did-navigate', () => { t.devOutline = null; t.devGrid = null; t.devEdit = false; t.devHello = false; });
  v.addEventListener('dom-ready', () => { if (S.settings.jsonViewer !== false && !t.google) nxJsonView(t); });
};

const nxShowActive10 = showActive;
showActive = function () {
  const r = nxShowActive10.apply(this, arguments);
  nxApplyViewport();
  return r;
};

const nxDevtools10 = devtools;
devtools = function () {
  const t = active;
  const opening = t && !t.internal && t.ready && !t.view.isDevToolsOpened();
  nxDevtools10();
  if (opening) nxConsoleHello(t);
};

/* ------------------------------------------------------------ dev kit popover */
async function nxPageStats(t) {
  return t.view.executeJavaScript(`(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    const res = performance.getEntriesByType('resource');
    const has = s => { try { return !!document.querySelector(s); } catch { return false; } };
    const fw = [];
    const reactish = () => { for (const el of [...document.querySelectorAll('body, body > *, body > * > *')].slice(0, 80)) if (Object.keys(el).some(k => k.startsWith('__react'))) return true; return false; };
    if (window.__NEXT_DATA__ || has('#__next') || has('script[src*="/_next/"]')) fw.push('Next.js');
    if (has('[data-reactroot]') || reactish()) fw.push('React');
    if (window.__NUXT__ || has('#__nuxt')) fw.push('Nuxt');
    if (window.__VUE__ || has('[data-v-app]') || has('[data-server-rendered]')) fw.push('Vue');
    const ng = document.querySelector('[ng-version]'); if (ng) fw.push('Angular ' + ng.getAttribute('ng-version'));
    if (has('[class*="svelte-"]')) fw.push('Svelte');
    if (has('astro-island, [data-astro-cid]') || has('[class*="astro-"]')) fw.push('Astro');
    if (window.jQuery && jQuery.fn) fw.push('jQuery ' + jQuery.fn.jquery);
    if (window.htmx) fw.push('htmx');
    if (window.Alpine) fw.push('Alpine.js');
    if (window.Shopify) fw.push('Shopify');
    if (has('link[href*="/wp-content/"], script[src*="/wp-includes/"]')) fw.push('WordPress');
    if (window.gsap) fw.push('GSAP');
    if (window.THREE) fw.push('three.js');
    const gen = document.querySelector('meta[name="generator" i]');
    if (gen && gen.content) fw.push(gen.content.slice(0, 40));
    const n = v => v == null || !isFinite(v) ? null : Math.round(v);
    return {
      ttfb: nav ? n(nav.responseStart - nav.requestStart) : null,
      dcl: nav ? n(nav.domContentLoadedEventEnd) : null,
      load: nav && nav.loadEventEnd ? n(nav.loadEventEnd) : null,
      requests: res.length + 1,
      bytes: res.reduce((a, r) => a + (r.transferSize || 0), nav ? nav.transferSize || 0 : 0),
      nodes: document.getElementsByTagName('*').length,
      heap: performance.memory ? performance.memory.usedJSHeapSize : null,
      proto: nav ? nav.nextHopProtocol : '',
      status: nav ? nav.responseStatus || 0 : 0,
      fw: [...new Set(fw)],
      ua: navigator.userAgent
    };
  })()`, false);
}

const nxMs = v => v == null ? '–' : v >= 1000 ? (v / 1000).toFixed(v >= 10000 ? 0 : 1) + ' s' : v + ' ms';
const nxBytes = v => v == null ? '–' : v >= 1048576 ? (v / 1048576).toFixed(1) + ' MB' : v >= 1024 ? Math.round(v / 1024) + ' KB' : v + ' B';

// Slop's read of the page: [mood cell in slop-moods.png, line]
function nxSlopVerdict(st) {
  if (!st) return [2, 'slop can’t see into this one.'];
  if (st.status >= 400) return [3, `HTTP ${st.status}. slop is worried.`];
  if (st.load == null) return [2, 'still loading. slop is watching the spinner.'];
  if (st.load > 4000) return [5, 'that took a while. slop took a nap.'];
  if (st.nodes > 6000) return [3, `${st.nodes.toLocaleString()} DOM nodes. slop is scared of this tree.`];
  if (st.load < 1000) return [0, 'fast page. slop approves.'];
  return [1, 'decent. slop is taking notes.'];
}
const nxFace = (cell, title) => `<span class="dk-face" title="${esc(title)}" style="background-position:${cell % 3 * 50}% ${Math.floor(cell / 3) * 100}%"></span>`;

async function nxDevKit(anchor) {
  if (openPop && openPop.el.classList.contains('devkit')) return closePop();
  const t = active;
  const web = t && !t.internal && t.view && t.ready && /^(https?|file):/.test(t.url || '');
  const s = S.settings;
  anchor = anchor || ($('#btn-dev') && $('#btn-dev').offsetParent ? $('#btn-dev') : $('#btn-menu'));
  if (!web) {
    const el = popover(anchor, `<div class="dk-head">${nxFace(2, 'nothing to sniff here')}<div class="dk-title"><b>Dev kit</b><small>Open a web page to inspect it.</small></div></div>
      <div class="dk-foot"><button class="btn sm" data-dk="settings">${icon('settings')}Developer settings</button></div>`, { cls: 'devkit' });
    $('[data-dk=settings]', el).onclick = () => { closePop(); openPage('settings', 'developer'); };
    return;
  }
  const vp = t.devVp ? t.devVp.key : 'full';
  const ports = NX_VIEWPORTS.filter(p => p[0] !== 'slop' || s.devSlopUnlocked || vp === 'slop');
  const agents = NX_AGENTS.filter(a => !a[2] || s.devSlopUnlocked || t.devUA === a[0]);
  const el = popover(anchor, `<div class="dk-head">${nxFace(1, 'sniffing…')}<div class="dk-title"><b>Dev kit</b><small>${esc(hostOf(t.url) || t.url)}<span class="dk-meta"></span></small></div>
      <button class="icon-btn" data-dk="inspect" title="Inspect (F12)">${icon('code')}</button></div>
    <div class="dk-stats"><span class="dk-wait">Measuring…</span></div>
    <div class="dk-fw"></div>
    <div class="dk-sec">
      <label class="dk-row"><span>${icon('outline')}Outline every element</span><span class="switch"><input type="checkbox" data-dk="outline" ${t.devOutline ? 'checked' : ''}><b></b></span></label>
      <label class="dk-row"><span>${icon('edit')}Edit text on the page</span><span class="switch"><input type="checkbox" data-dk="edit" ${t.devEdit ? 'checked' : ''}><b></b></span></label>
      <label class="dk-row"><span>${icon('grid')}Show a layout grid</span><span class="switch"><input type="checkbox" data-dk="grid" ${t.devGrid ? 'checked' : ''}><b></b></span></label>
    </div>
    <div class="dk-sec">
      <div class="dk-label">${icon('devices')}Viewport width</div>
      <div class="dk-ports">${ports.map(([k, l]) => `<button class="${vp === k ? 'on' : ''}" data-vp="${k}">${l}</button>`).join('')}</div>
      <div class="dk-label">${icon('globe')}User agent</div>
      <select class="inp dk-ua">${agents.map(([ua, l]) => `<option value="${esc(ua)}" ${(t.devUA || '') === ua ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
    </div>
    <div class="dk-foot">
      <button class="btn sm" data-dk="source">${icon('file')}Source</button>
      <button class="btn sm" data-dk="curl">${icon('copy')}Copy as cURL</button>
      <button class="btn sm" data-dk="pick">${icon('pipette')}Pick a colour</button>
      <button class="btn sm" data-dk="storage">${icon('trash')}Clear storage</button>
      <button class="btn sm" data-dk="hard" title="Reload without cache (Ctrl+Shift+R)">${icon('reload')}Hard reload</button>
    </div>`, { cls: 'devkit' });

  $('[data-dk=inspect]', el).onclick = () => { closePop(); devtools(); };
  $('[data-dk=source]', el).onclick = () => { closePop(); viewSource(); };
  $('[data-dk=hard]', el).onclick = () => { closePop(); reload(true); };
  $('[data-dk=curl]', el).onclick = async () => {
    const ua = t.devUA || await t.view.executeJavaScript('navigator.userAgent', false).catch(() => '');
    const q = x => "'" + String(x).replace(/'/g, `'\\''`) + "'";
    navigator.clipboard.writeText(`curl ${q(t.url)} \\\n  -H ${q('User-Agent: ' + ua)} \\\n  --compressed`);
    toast('Copied as cURL (cookies left out on purpose)');
  };
  $('[data-dk=storage]', el).onclick = async () => {
    await t.view.executeJavaScript('try { localStorage.clear(); sessionStorage.clear(); } catch {}', false).catch(() => { });
    closePop(); toast('Cleared localStorage and sessionStorage for ' + (hostOf(t.url) || 'this page')); reload();
  };
  $('[data-dk=outline]', el).onchange = e => nxDevOutline(t, e.target.checked);
  $('[data-dk=grid]', el).onchange = e => nxDevGrid(t, e.target.checked);
  $('[data-dk=pick]', el).onclick = async () => {
    const hex = await t.view.executeJavaScript(`(async () => { if (!window.EyeDropper) return null; try { const r = await new EyeDropper().open(); return r.sRGBHex; } catch { return ''; } })()`, true).catch(() => null);
    if (hex === null) return toast('This page’s engine has no colour picker');
    if (!hex) return;
    try { await navigator.clipboard.writeText(hex); toast('Copied ' + hex); } catch { toast(hex); }
  };
  $('[data-dk=edit]', el).onchange = e => nxDevEdit(t, e.target.checked);
  $$('[data-vp]', el).forEach(b => b.onclick = () => {
    nxSetViewport(t, b.dataset.vp);
    $$('[data-vp]', el).forEach(x => x.classList.toggle('on', x === b));
  });
  $('.dk-ua', el).onchange = e => nxSetAgent(t, e.target.value);

  // three pokes on Slop's face unlock his viewport and user agent
  let pokes = 0;
  $('.dk-head', el).addEventListener('click', e => {
    const face = e.target.closest('.dk-face');
    if (!face) return;
    face.classList.remove('boop'); void face.offsetWidth; face.classList.add('boop');
    if (++pokes < 3 || s.devSlopUnlocked) return;
    s.devSlopUnlocked = true; saveSettings();
    toast('Slop unlocked a cat-sized viewport and his own user agent');
    closePop(); setTimeout(() => nxDevKit(anchor), dur(160) + 20);
  });

  const st = await nxPageStats(t).catch(() => null);
  if (!el.isConnected) return;
  const [cell, line] = nxSlopVerdict(st);
  $('.dk-face', el).outerHTML = nxFace(cell, line);
  if (!st) { $('.dk-stats', el).innerHTML = '<span class="dk-wait">This page doesn’t allow scripts from the browser.</span>'; return; }
  $('.dk-meta', el).textContent = [st.status ? 'HTTP ' + st.status : '', st.proto].filter(Boolean).map(x => ' · ' + x).join('');
  const cells = [['TTFB', nxMs(st.ttfb)], ['DOM ready', nxMs(st.dcl)], ['Load', nxMs(st.load)], ['Requests', st.requests.toLocaleString()], ['Transferred', nxBytes(st.bytes)], ['DOM nodes', st.nodes.toLocaleString()]];
  if (st.heap) cells.push(['JS heap', nxBytes(st.heap)]);
  $('.dk-stats', el).innerHTML = cells.map(([k, v]) => `<div><small>${k}</small><b>${esc(v)}</b></div>`).join('');
  $('.dk-fw', el).innerHTML = st.fw.length ? `<small>Built with</small>${st.fw.map(f => `<span>${esc(f)}</span>`).join('')}` : '<small>No framework spotted. hand-written HTML, respect.</small>';
}

function nxDevOutline(t, on) {
  if (!t.view) return;
  if (on && !t.devOutline) t.view.insertCSS(NX_DEV_OUTLINE_CSS).then(k => { t.devOutline = k; }).catch(() => { });
  else if (!on && t.devOutline) { t.view.removeInsertedCSS(t.devOutline).catch(() => { }); t.devOutline = null; }
}
function nxDevGrid(t, on) {
  if (!t.view) return;
  if (on && !t.devGrid) t.view.insertCSS(NX_DEV_GRID_CSS).then(k => { t.devGrid = k; }).catch(() => { });
  else if (!on && t.devGrid) { t.view.removeInsertedCSS(t.devGrid).catch(() => { }); t.devGrid = null; }
}
function nxDevEdit(t, on) {
  if (!t.view) return;
  t.devEdit = on;
  t.view.executeJavaScript(`document.designMode = '${on ? 'on' : 'off'}'`, false).catch(() => { });
  if (on) toast('Click any text on the page to edit it. Reloading undoes everything.');
}
function nxSetAgent(t, ua) {
  if (!t.view) return;
  if (t.devUAOrig == null) t.devUAOrig = t.view.getUserAgent();
  t.devUA = ua || '';
  t.view.setUserAgent(ua || t.devUAOrig);
  t.view.reload();
  toast(ua ? 'User agent changed for this tab' : 'User agent back to normal');
}

/* ------------------------------------------------------------ responsive viewport */
function nxSetViewport(t, key, rotate) {
  const p = NX_VIEWPORTS.find(x => x[0] === key);
  if (!p || key === 'full') t.devVp = null;
  else {
    const [, , w, h, label] = p;
    const flip = rotate ? !(t.devVp && t.devVp.flip) : false;
    t.devVp = { key, w: flip ? h : w, h: flip ? w : h, label, flip };
  }
  nxApplyViewport();
}
function nxApplyViewport() {
  const views = $('#views');
  if (!views) return;
  const t = active;
  const vp = t && !t.internal && t.view && t.devVp;
  $$('#views webview.rsp').forEach(v => { if (!vp || v !== t.view) { v.classList.remove('rsp'); v.style.removeProperty('--rw'); v.style.removeProperty('--rh'); } });
  views.classList.toggle('rsp-on', !!vp);
  let bar = $('#rsp-bar');
  if (!vp) { if (bar) bar.remove(); return; }
  t.view.classList.add('rsp');
  t.view.style.setProperty('--rw', vp.w + 'px');
  t.view.style.setProperty('--rh', vp.h + 'px');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'rsp-bar';
    $('#content').appendChild(bar);
  }
  bar.innerHTML = `<span>${esc(vp.label)}</span><b>${vp.w} × ${vp.h}</b><button class="icon-btn" data-r="rot" title="Rotate">${icon('rotate')}</button><button class="icon-btn" data-r="x" title="Back to full width">${icon('x')}</button>`;
  bar.classList.toggle('slop', vp.key === 'slop');
  $('[data-r=rot]', bar).onclick = () => nxSetViewport(t, vp.key, true);
  $('[data-r=x]', bar).onclick = () => nxSetViewport(t, 'full');
}

/* ------------------------------------------------------------ Slop says hi in the page console */
function nxConsoleHello(t) {
  if (t.devHello || t.incognito || t.google || S.settings.devConsoleHello === false) return;
  t.devHello = true;
  const art = `padding: 30px 36px; background: url(${NX_SLOP_MINI}) no-repeat center / contain; font-size: 1px;`;
  const msg = ['slop was here.', 'he can’t read minified code either.', 'check the Network tab before you blame the backend.', 'if it works on localhost, it works on localhost.'][Math.floor(Math.random() * 4)];
  setTimeout(() => t.view.executeJavaScript(`console.log('%c ' + '%c' + ${JSON.stringify(msg)}, ${JSON.stringify(art)}, 'font: 12px ui-monospace, monospace; color: #b48ead; padding-left: 4px;')`, false).catch(() => { }), 700);
}

/* ------------------------------------------------------------ JSON viewer */
const NX_JSON_CSS = `
html, body { margin: 0; background: var(--nxj-bg); }
#nxj { --k: #9cdcfe; --s: #ce9178; --n: #b5cea8; --b: #569cd6; --z: #808080; --p: #8b8f99; --fg: #d4d4d4; --line: #2a2d33;
  font: 13px/1.6 ui-monospace, "Cascadia Code", Consolas, monospace; color: var(--fg); min-height: 100vh; }
#nxj.light { --k: #0451a5; --s: #a31515; --n: #098658; --b: #0000ff; --z: #6b6f78; --p: #6b6f78; --fg: #1f2328; --line: #d8dbe0; }
#nxj .bar { position: sticky; top: 0; z-index: 2; display: flex; gap: 6px; align-items: center; padding: 6px 12px; background: var(--nxj-bg); border-bottom: 1px solid var(--line); font-family: system-ui, "Segoe UI", sans-serif; font-size: 12px; }
#nxj .bar button { border: 1px solid var(--line); background: transparent; color: var(--fg); border-radius: 5px; padding: 3px 9px; cursor: pointer; font: inherit; }
#nxj .bar button.on { background: var(--line); }
#nxj .bar .path { margin-left: auto; color: var(--p); font: 12px ui-monospace, Consolas, monospace; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 55vw; }
#nxj .tree { padding: 8px 14px 60px; }
#nxj .raw { padding: 8px 14px 60px; margin: 0; white-space: pre-wrap; word-break: break-all; }
#nxj details > .kids { padding-left: 18px; border-left: 1px solid var(--line); margin-left: 4px; }
#nxj summary { cursor: pointer; list-style: none; }
#nxj summary::-webkit-details-marker { display: none; }
#nxj summary::before { content: "▸"; display: inline-block; width: 1em; color: var(--p); }
#nxj details[open] > summary::before { content: "▾"; }
#nxj .row { padding-left: 1em; }
#nxj .k { color: var(--k); cursor: copy; }
#nxj .s { color: var(--s); word-break: break-word; }
#nxj .s a { color: inherit; }
#nxj .n { color: var(--n); } #nxj .b { color: var(--b); } #nxj .z { color: var(--z); }
#nxj .c { color: var(--p); font-style: italic; margin-left: 6px; }
#nxj details[open] > summary > .c { display: none; }
#nxj .more { color: var(--p); padding-left: 1em; cursor: pointer; text-decoration: underline; }
#nxj .slop { position: fixed; left: 18px; bottom: -6px; width: 72px; height: 61px; background: var(--slop) no-repeat center bottom / contain; transform: translateY(70%); transition: transform .35s cubic-bezier(.3, 1.4, .5, 1); }
#nxj .slop.peek, #nxj .slop:hover { transform: translateY(8%); }
`;

function nxJsonPageScript(opts) {
  if (window.__nxJson) return 'done';
  const type = document.contentType || '';
  if (!/^(application|text)\/([\w.-]+\+)?json$/i.test(type)) return 'skip';
  const pre = document.querySelector('body > pre');
  const raw = pre ? pre.textContent : (document.body ? document.body.innerText : '');
  if (raw.length > 12e6) return 'big';
  let data;
  try { data = JSON.parse(raw); } catch { return 'bad'; }
  window.__nxJson = true;
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const PAGE = 300;
  const keyPath = (parent, k) => typeof k === 'number' ? `${parent}[${k}]` : /^[A-Za-z_$][\w$]*$/.test(k) ? `${parent}.${k}` : `${parent}[${JSON.stringify(k)}]`;
  const root = h('div'); root.id = 'nxj'; if (opts.light) root.className = 'light';
  const bar = h('div', 'bar');
  const bTree = h('button', 'on', 'Tree'), bRaw = h('button', '', 'Raw'), bPretty = h('button', '', 'Pretty');
  const bOpen = h('button', '', 'Expand all'), bShut = h('button', '', 'Collapse all'), bCopy = h('button', '', 'Copy');
  const path = h('span', 'path', 'click a key to copy its path');
  bar.append(bTree, bRaw, bPretty, bOpen, bShut, bCopy, path);
  const tree = h('div', 'tree'), rawEl = h('pre', 'raw');
  const value = v => {
    if (v === null) return h('span', 'z', 'null');
    if (typeof v === 'string') {
      const s = h('span', 's');
      if (/^https?:\/\/\S+$/.test(v) && v.length < 2000) { const a = h('a', '', JSON.stringify(v)); a.href = v; s.append(a); } else s.textContent = JSON.stringify(v);
      return s;
    }
    return h('span', typeof v === 'number' ? 'n' : 'b', String(v));
  };
  const keyEl = (k, p) => { if (k === undefined) return null; const e = h('span', 'k', typeof k === 'number' ? String(k) : JSON.stringify(k)); e.dataset.path = p; return e; };
  const fill = (box, v, p, from) => {
    const entries = Array.isArray(v) ? v.map((x, i) => [i, x]) : Object.entries(v);
    const end = Math.min(entries.length, from + PAGE);
    for (let i = from; i < end; i++) box.append(node(entries[i][0], entries[i][1], keyPath(p, entries[i][0]), 99));
    if (end < entries.length) {
      const more = h('div', 'more', `show ${Math.min(PAGE, entries.length - end)} more of ${entries.length - end}`);
      more.onclick = () => { more.remove(); fill(box, v, p, end); };
      box.append(more);
    }
  };
  const node = (k, v, p, depth) => {
    if (v === null || typeof v !== 'object') {
      const row = h('div', 'row'); const ke = keyEl(k, p);
      if (ke) row.append(ke, ': ');
      row.append(value(v)); return row;
    }
    const arr = Array.isArray(v), n = arr ? v.length : Object.keys(v).length;
    const d = h('details'), sum = h('summary'), kids = h('div', 'kids');
    const ke = keyEl(k, p);
    if (ke) sum.append(ke, ': ');
    sum.append(h('span', '', arr ? '[' : '{'), h('span', 'c', n === 0 ? 'empty' : arr ? `${n} item${n === 1 ? '' : 's'}` : `${n} key${n === 1 ? '' : 's'}`));
    d.append(sum, kids);
    let filled = false;
    d.addEventListener('toggle', () => { if (d.open && !filled) { filled = true; fill(kids, v, p, 0); } });
    if (depth < 2 && n <= 200) d.open = true;
    return d;
  };
  tree.append(node(undefined, data, '$', 0));
  const show = mode => {
    [bTree, bRaw, bPretty].forEach(b => b.classList.toggle('on', b === mode));
    tree.hidden = mode !== bTree; rawEl.hidden = mode === bTree;
    if (mode === bRaw) rawEl.textContent = raw;
    if (mode === bPretty) rawEl.textContent = JSON.stringify(data, null, 2);
  };
  bTree.onclick = () => show(bTree); bRaw.onclick = () => show(bRaw); bPretty.onclick = () => show(bPretty);
  bOpen.onclick = () => { show(bTree); let budget = 4000; const walk = () => { const shut = [...tree.querySelectorAll('details:not([open])')]; for (const d of shut) { if (budget-- <= 0) return; d.open = true; } if (shut.length) walk(); }; walk(); };
  bShut.onclick = () => { show(bTree); tree.querySelectorAll('details[open]').forEach((d, i) => { if (i) d.open = false; }); };
  bCopy.onclick = () => { navigator.clipboard.writeText(rawEl.hidden ? JSON.stringify(data, null, 2) : rawEl.textContent).then(() => { bCopy.textContent = 'Copied'; setTimeout(() => { bCopy.textContent = 'Copy'; }, 1200); }, () => {}); };
  tree.addEventListener('mouseover', e => { const k = e.target.closest('.k'); if (k) path.textContent = k.dataset.path; });
  tree.addEventListener('click', e => {
    const k = e.target.closest('.k'); if (!k) return;
    e.preventDefault();
    navigator.clipboard.writeText(k.dataset.path).then(() => { path.textContent = 'copied ' + k.dataset.path; }, () => {});
  });
  root.append(bar, tree, rawEl); rawEl.hidden = true;
  // slop peeks out if the response mentions him, or if there's nothing in it at all
  const empty = typeof data === 'object' && data !== null && Object.keys(data).length === 0;
  if (/"slop"/i.test(raw) || empty) {
    const slop = h('div', 'slop');
    slop.style.setProperty('--slop', `url(${opts.slop})`);
    slop.title = empty ? 'slop sniffed this twice. it’s empty.' : 'someone said slop';
    root.append(slop);
    setTimeout(() => slop.classList.add('peek'), 600);
    setTimeout(() => slop.classList.remove('peek'), 3200);
  }
  document.body.replaceChildren(root);
  document.documentElement.style.setProperty('--nxj-bg', opts.light ? '#ffffff' : '#1b1d22');
  document.documentElement.style.colorScheme = opts.light ? 'light' : 'dark';
  return 'ok';
}

async function nxJsonView(t) {
  const v = t.view;
  const url = v.getURL();
  if (!/^(https?|file):/.test(url) || isPdfUrl(url)) return;
  const opts = { light: document.body.classList.contains('light'), slop: NX_SLOP_MINI };
  const r = await v.executeJavaScript(`(${nxJsonPageScript})(${JSON.stringify(opts)})`, false).catch(() => 'err');
  if (r === 'ok') v.insertCSS(NX_JSON_CSS).catch(() => { });
}

/* ------------------------------------------------------------ Slop in the code viewer: search for him */
document.addEventListener('input', e => {
  if (e.target.id !== 'sv-q' || !/^\s*slop\s*$/i.test(e.target.value)) return;
  const page = e.target.closest('.sv-page');
  if (!page || $('.sv-slop', page)) return;
  const s = document.createElement('img');
  s.className = 'sv-slop';
  s.src = 'assets/slop/slop.png';
  s.alt = '';
  s.title = 'you found him';
  page.appendChild(s);
  setTimeout(() => s.classList.add('out'), 3600);
  setTimeout(() => s.remove(), 4200);
}, true);

/* ------------------------------------------------------------ toolbar button, menus, palette, shortcuts */
(function nxDevButton() {
  const b = document.createElement('button');
  b.className = 'tb-btn icon-only';
  b.id = 'btn-dev';
  b.title = 'Dev kit (Ctrl+Shift+D)';
  b.innerHTML = icon('terminal');
  b.onclick = () => nxDevKit(b);
  const before = $('#btn-plugins');
  if (before) before.before(b);
})();
function nxSyncDevButton() { const b = $('#btn-dev'); if (b) b.style.display = S.settings.devToolbar ? '' : 'none'; }
const nxApplySettings10 = applySettings;
applySettings = function () { nxApplySettings10.apply(this, arguments); nxSyncDevButton(); };
if (S.settings) nxSyncDevButton();

SC['ctrl+shift+d'] = () => nxDevKit();
// these were bound to the old functions when renderer.js built SC
SC['f12'] = SC['ctrl+shift+i'] = () => devtools();

const nxPalette10 = paletteCommands;
paletteCommands = function () {
  const c = (label, ic, k, run) => ({ label, ico: icon(ic), k, run });
  const t = active, web = t && !t.internal && t.view && t.ready;
  return [...nxPalette10(),
    c('Dev kit', 'terminal', 'Ctrl+Shift+D', () => nxDevKit()),
    ...(web ? [
      c(t.devOutline ? 'Stop outlining elements' : 'Outline every element', 'outline', '', () => nxDevOutline(t, !t.devOutline)),
      c(t.devGrid ? 'Hide the layout grid' : 'Show a layout grid', 'grid', '', () => nxDevGrid(t, !t.devGrid)),
      c(t.devEdit ? 'Stop editing page text' : 'Edit text on the page', 'edit', '', () => nxDevEdit(t, !t.devEdit)),
      c(t.devVp ? 'Back to full-width viewport' : 'Responsive mode: phone width', 'devices', '', () => nxSetViewport(t, t.devVp ? 'full' : 'phone'))
    ] : []),
    c(S.settings.jsonViewer !== false ? 'Turn off the JSON viewer' : 'Turn on the JSON viewer', 'braces', '', () => { S.settings.jsonViewer = S.settings.jsonViewer === false; saveSettings(); toast(S.settings.jsonViewer ? 'JSON viewer on' : 'JSON viewer off'); })];
};

const nxMainMenu10 = mainMenu;
mainMenu = function () {
  nxMainMenu10();
  const m = openPop && openPop.el;
  if (!m) return;
  const ref = [...$$('.mi', m)].find(b => /Developer tools/.test(b.textContent));
  if (!ref) return;
  const b = document.createElement('button');
  b.className = 'mi';
  b.innerHTML = `${icon('terminal')}<span>Dev kit</span><span class="k">Ctrl+Shift+D</span>`;
  b.onclick = () => { closePop(); setTimeout(() => nxDevKit(), 30); };
  ref.after(b);
  const z = S.settings.uiScale / 100, H = innerHeight / z;
  if (m.offsetTop + m.offsetHeight > H - 8) m.style.top = Math.max(8, H - m.offsetHeight - 8) + 'px';
};

const nxRenderSettings10 = renderSettings;
renderSettings = function (el) {
  nxRenderSettings10(el);
  const br = $('#sec-browsing', el);
  if (!br) return;
  br.insertAdjacentHTML('afterend', `<section class="card" id="sec-developer"><h2>${icon('terminal')}Developer</h2><p class="d">Tools for people who build websites. The dev kit (Ctrl+Shift+D) works whether or not the button is in the toolbar.</p>
    ${optToggle('devToolbar', 'Dev kit button', 'Show the dev kit in the toolbar, next to plugins')}
    <label class="opt"><span class="ol"><b>Developer experience</b><small>Adjusts the level of Slop’s developer tips.</small></span><span class="oc"><select class="inp" id="dev-experience">${nxDevExperienceOptions()}</select></span></label>
    ${optToggle('jsonViewer', 'JSON viewer', 'Show API responses as a tree you can fold, search with Ctrl+F and copy paths from')}
    ${optToggle('devConsoleHello', 'Say hi in the console', 'When you open DevTools on a page, Slop leaves a note in its console')}
  </section>`);
  $$('#sec-developer [data-key]', el).forEach(inp => inp.addEventListener('change', () => { S.settings[inp.dataset.key] = inp.checked; settingChanged(inp.dataset.key); }));
  $('#dev-experience', el).addEventListener('change', e => {
    S.settings.devExperience = nxDevExperience(e.target.value);
    saveSettings();
  });
};

const nxSheet10 = nxShortcutSheet;
nxShortcutSheet = function () {
  nxSheet10();
  const col = [...$$('#kb-sheet .kb-col')].find(c => /Pages/.test(c.textContent));
  if (col) col.insertAdjacentHTML('beforeend', `<div class="kb-row"><span>Dev kit</span><span><kbd class="k">Ctrl</kbd><kbd class="k">Shift</kbd><kbd class="k">D</kbd></span></div>`);
};
SC['ctrl+/'] = () => nxShortcutSheet();
